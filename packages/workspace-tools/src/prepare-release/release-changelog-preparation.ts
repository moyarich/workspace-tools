import type { ReleaseFileUpdate } from "./preparation-report-types.js";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ChangesetsPlan } from "./changesets-engine.js";
import type { PublishedVersions } from "./publication-state.js";
import {
  gitReleaseNotes,
  type GitReleaseBaseline,
} from "./git-release-notes.js";
import { githubReleaseNotes } from "./github-release-notes.js";
import {
  finalizeChangelog,
  releaseChangelogEntry,
} from "./keep-a-changelog.js";

import type { ReviewedReleaseChangelog } from "./release-preparation-state.js";

export type GeneratedReleaseChangelog = {
  name: string;
  version: string;
} & ReturnType<typeof releaseChangelogEntry>;
export interface ReleaseChangelogOptions {
  all?: boolean;
  fromGit?: boolean;
  outputNotes: boolean;
  changelogs?: Record<string, ReviewedReleaseChangelog>;
}
export interface ReleaseChangelogSources {
  git: typeof gitReleaseNotes;
  github: typeof githubReleaseNotes;
  hasGitHubCredentials: () => boolean;
}

/** Generate changelog updates or rendered entries without mutating the supplied plan or workspace. */
export function prepareReleaseChangelogs(
  root: string,
  plan: ChangesetsPlan,
  publishedVersions: PublishedVersions,
  options: ReleaseChangelogOptions,
  sources: ReleaseChangelogSources = {
    git: gitReleaseNotes,
    github: githubReleaseNotes,
    hasGitHubCredentials: () =>
      Boolean(process.env.GITHUB_REPOSITORY && process.env.GH_TOKEN),
  },
) {
  const generatedChangelogs: GeneratedReleaseChangelog[] = [];
  const updates: ReleaseFileUpdate[] = [];
  const baselines = new Map<string, GitReleaseBaseline>();
  // Changelog preparation is explicitly enabled by the supplied state.
  // Existing consumers keep the manifest-only behavior.
  if (options.all || options.changelogs !== undefined) {
    const changelogs =
      options.changelogs === undefined ? {} : options.changelogs;
    if (
      !changelogs ||
      typeof changelogs !== "object" ||
      Array.isArray(changelogs)
    )
      throw new Error("Invalid changelog state");
    const releaseNames = new Set(plan.packages.map((p) => p.name));
    for (const name of Object.keys(changelogs)) {
      if (!releaseNames.has(name))
        throw new Error(
          "Changelog requested for package outside release plan: " + name,
        );
    }
    for (const pkg of plan.packages) {
      if (!options.all && !Object.hasOwn(changelogs, pkg.name)) continue;
      const entry = Object.hasOwn(changelogs, pkg.name)
        ? changelogs[pkg.name]
        : {};
      if (
        !entry ||
        typeof entry !== "object" ||
        (entry.notes !== undefined && typeof entry.notes !== "string")
      )
        throw new Error("Invalid reviewed changelog notes: " + pkg.name);
      const file = resolve(root, pkg.directory, "CHANGELOG.md");
      const snapshot = existsSync(file) ? readFileSync(file, "utf8") : null;
      const original = snapshot ?? "";
      const gitNotes = () =>
        sources.git(root, pkg, publishedVersions[pkg.name], (baseline) =>
          baselines.set(pkg.name, baseline),
        );
      const dependencyNotes = plan.dependencyNotes[pkg.name];
      const combine = (...notes: Array<string | undefined | null>) =>
        notes.filter(Boolean).join("\n\n");
      const finalize = (notes: string) =>
        finalizeChangelog(original, pkg.version, notes, entry.links);
      const draft = sources.github(root, pkg, null, "draft");
      let sourceNotes = combine(
        entry.notes,
        draft,
        options.fromGit ? gitNotes() : "",
      );
      let content;
      try {
        content = finalize(sourceNotes);
      } catch (error) {
        if (!(error instanceof Error) || error.message !== "No release notes")
          throw error;
        // Offline callers with dependency notes need not have a Git history.
        if (sources.hasGitHubCredentials() || !dependencyNotes) {
          const commits = gitNotes();
          const prs = sources.github(
            root,
            pkg,
            baselines.get(pkg.name) ?? null,
            "prs",
          );
          sourceNotes = prs || commits;
        }
        if (!sourceNotes && !dependencyNotes)
          throw new Error(
            "Missing release notes: " + pkg.name + "@" + pkg.version,
            { cause: error },
          );
      }
      if (!content || dependencyNotes)
        content = finalize(combine(sourceNotes, dependencyNotes));
      if (options.outputNotes) {
        generatedChangelogs.push({
          name: pkg.name,
          version: pkg.version,
          ...releaseChangelogEntry(content, pkg.version),
        });
      } else if (content !== original) {
        updates.push({ file, content, original: snapshot });
      }
    }
  }

  return { changelogs: generatedChangelogs, updates, baselines };
}
