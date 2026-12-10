import { createGitCommand } from "../git/command.ts";

/** Package-scoped Git history used for release notes. */
export interface GitReleaseBaseline {
  tags: string[];
  commit: string | null;
  range: string;
}
/** Identify the package whose notes are requested. */
export interface NotesPackage {
  name: string;
  directory: string;
}

/** Generate package-scoped notes from the published baseline rather than a newer prepared tag. */
export function gitReleaseNotes(
  root: string,
  pkg: NotesPackage,
  publishedVersion: string | null,
  reportBaseline: (baseline: GitReleaseBaseline) => void = () => {},
) {
  const command = createGitCommand(root);
  const git = (...args: string[]) => command(args);
  if (git("rev-parse", "--is-shallow-repository") === "true")
    throw new Error(
      "Git changelog requires full history; fetch tags and unshallow the checkout",
    );
  let range = "HEAD";
  let baseline: GitReleaseBaseline = { tags: [], commit: null, range };
  if (publishedVersion !== null) {
    const prefixes = [
      ...new Set([pkg.name, pkg.directory === "." ? pkg.name : pkg.directory]),
    ];
    const tags = new Set(git("tag", "--list").split("\n"));
    const matching = prefixes
      .flatMap((prefix) => [
        prefix + "@v" + publishedVersion,
        prefix + "@" + publishedVersion,
      ])
      .filter((tag) => tags.has(tag));
    if (!matching.length)
      throw new Error(
        "Missing published release tag for " +
          pkg.name +
          "@" +
          publishedVersion,
      );
    const commits = [
      ...new Set(
        matching.map((tag) =>
          git("rev-parse", "refs/tags/" + tag + "^{commit}"),
        ),
      ),
    ];
    if (commits.length !== 1)
      throw new Error("Conflicting published release tags for " + pkg.name);
    git("merge-base", "--is-ancestor", commits[0], "HEAD");
    range = commits[0] + "..HEAD";
    baseline = { tags: matching, commit: commits[0], range };
  }
  reportBaseline(baseline);
  const dir = pkg.directory === "." ? "" : pkg.directory + "/";
  const subjects = git(
    "log",
    "--no-merges",
    "--format=%s",
    range,
    "--",
    pkg.directory,
    ":(exclude)" + dir + "CHANGELOG.md",
    ":(exclude)" + dir + "package-lock.json",
  );
  const groups = new Map<string, Set<string>>();
  for (const subject of subjects.split("\n").filter(Boolean)) {
    const match =
      /^(feat|fix|perf|refactor|revert|docs|style|test|build|ci|chore)(?:\([^)]*\))?(!)?:\s*(.+)$/i.exec(
        subject,
      );
    const type = match?.[1].toLowerCase();
    if (
      ["docs", "style", "test", "build", "ci", "chore"].includes(type ?? "") &&
      !match?.[2]
    )
      continue;
    if (/^(release|bump version|merge )\b/i.test(subject)) continue;
    const category = match?.[2]
      ? "Changed"
      : type === "feat"
        ? "Added"
        : type === "fix"
          ? "Fixed"
          : "Changed";
    const message = (match ? match[3] : subject).trim();
    if (!message) continue;
    if (!groups.has(category)) groups.set(category, new Set());
    groups.get(category)!.add("- " + message);
  }
  return [...groups]
    .map(
      ([category, lines]) => "### " + category + "\n\n" + [...lines].join("\n"),
    )
    .join("\n\n");
}
