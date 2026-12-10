import {
  executeGitHubApi,
  githubRepositoryPath,
} from "../github-api/transport.ts";
import {
  githubApiPaginationArgs,
  parseGitHubApiPages,
} from "../github-api/pagination.ts";
import { createGitCommand } from "../git/command.ts";
import type { GitReleaseBaseline, NotesPackage } from "./git-release-notes.ts";

interface GitHubDraft {
  draft: boolean;
  tag_name: string;
  body?: string | null;
}
interface GitHubPull {
  merged_at?: string | null;
  number: number;
  title: string;
  labels?: { name: string }[];
}
interface GitHubFile {
  filename: string;
}

// Read-only GitHub sources. Standalone CLI users can supply reviewed notes
// without GitHub credentials; the reusable workflow supplies GH_TOKEN.
/** Read draft or merged pull request notes from GitHub; returns empty text without credentials. */
export function githubReleaseNotes(
  root: string,
  pkg: NotesPackage & { version: string },
  baseline: GitReleaseBaseline | null | undefined,
  source: "draft" | "prs",
): string {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo || !process.env.GH_TOKEN) return "";
  const apiRoot = githubRepositoryPath(repo);
  const gh = <T>(endpoint: string): T[] =>
    parseGitHubApiPages(
      executeGitHubApi(githubApiPaginationArgs(endpoint), { cwd: root }),
    ).flat() as T[];
  const prefixes = [
    ...new Set([pkg.name, pkg.directory === "." ? pkg.name : pkg.directory]),
  ];
  if (source === "draft") {
    const tags = new Set(
      prefixes.flatMap((prefix) => [
        prefix + "@" + pkg.version,
        prefix + "@v" + pkg.version,
      ]),
    );
    const drafts = gh<GitHubDraft>(apiRoot + "/releases?per_page=100").filter(
      (release) => release.draft && tags.has(release.tag_name),
    );
    if (drafts.length > 1)
      throw new Error("Multiple matching drafts: " + pkg.name);
    return draftNotes(drafts[0]?.body ?? "");
  }
  if (!baseline)
    throw new Error("Git baseline required for pull request notes");
  const range = baseline.range;
  const commits = createGitCommand(
    root,
    true,
    "inherit",
  )(["log", "--format=%H", range, "--", pkg.directory])
    .trim()
    .split("\n")
    .filter(Boolean);
  const seen = new Set<number>();
  const groups = new Map<string, string[]>();
  for (const sha of commits) {
    for (const pr of gh<GitHubPull>(
      apiRoot + "/commits/" + sha + "/pulls?per_page=100",
    )) {
      if (!pr.merged_at || seen.has(pr.number)) continue;
      seen.add(pr.number);
      const labels = new Set(
        (pr.labels ?? []).map((label) => label.name.toLowerCase()),
      );
      if (
        ["skip-changelog", "chore", "maintenance", "ci", "tests"].some(
          (label) => labels.has(label),
        )
      )
        continue;
      if (
        /^(chore|ci|test|build|style|refactor)(?:\([^)]*\))?:/i.test(
          pr.title,
        ) &&
        !labels.has("breaking")
      )
        continue;
      const files = gh<GitHubFile>(
        apiRoot + "/pulls/" + pr.number + "/files?per_page=100",
      );
      const relevant = files.some(({ filename }) => {
        const prefix = pkg.directory === "." ? "" : pkg.directory + "/";
        if (!filename.startsWith(prefix)) return false;
        const local = filename.slice(prefix.length);
        return (
          !/(^|\/)(tests?|__tests__|__mocks__|__snapshots__)(\/|$)|\.(test|spec)\.[^/]+$/.test(
            local,
          ) && !/^(CHANGELOG\.md|package-lock\.json)$/.test(local)
        );
      });
      if (!relevant) continue;
      const category = labels.has("breaking")
        ? "Changed"
        : labels.has("enhancement") ||
            labels.has("feature") ||
            /^feat(?:\([^)]*\))?:/i.test(pr.title)
          ? "Added"
          : labels.has("bug") ||
              labels.has("fix") ||
              /^fix(?:\([^)]*\))?:/i.test(pr.title)
            ? "Fixed"
            : "Changed";
      if (!groups.has(category)) groups.set(category, []);
      groups
        .get(category)!
        .push(
          "- " +
            pr.title.replace(/[\r\n]+/g, " ").trim() +
            " (#" +
            pr.number +
            ")",
        );
    }
  }
  return [...groups]
    .map(([category, lines]) => "### " + category + "\n\n" + lines.join("\n"))
    .join("\n\n");
}

// Convert the existing draft's public notes to Keep a Changelog categories,
// without importing generated-region metadata or installation instructions.
/** Convert public draft notes to Keep a Changelog categories. */
export function draftNotes(body: string): string {
  const groups = new Map<string, string[]>();
  let category = "Changed";
  for (const raw of body.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (/^## Install\b/i.test(line)) break;
    if (/^#{2,3} /.test(line)) {
      const heading = line.replace(/^#+\s*/, "").toLowerCase();
      category =
        (
          {
            features: "Added",
            added: "Added",
            "bug fixes": "Fixed",
            fixed: "Fixed",
            removed: "Removed",
            deprecated: "Deprecated",
            security: "Security",
          } as Record<string, string>
        )[heading] ?? "Changed";
      continue;
    }
    if (
      !line ||
      /^(?:[-*]\s*)?(?:initial release|no changes)\.?$/i.test(line) ||
      /^[-]{3,}$|^>|^\x60{3}/.test(line)
    )
      continue;
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category)!.push("- " + line.replace(/^[-*]\s+/, ""));
  }
  return [...groups]
    .map(
      ([heading, lines]) =>
        "### " + heading + "\n\n" + [...new Set(lines)].join("\n"),
    )
    .join("\n\n");
}
