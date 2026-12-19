import type { GitCommand } from "./command.ts";

/** Recognize the full SHA-1 object identities used by the release contracts. */
export function isFullGitSha(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{40}$/i.test(value);
}

/** Resolve a revision to a verified commit without accepting command options. */
export function resolveGitCommit(git: GitCommand, revision: string): string {
  if (!revision || revision.startsWith("-") || /[\r\n\0]/.test(revision))
    throw Error("Invalid Git revision");
  const commit = git([
    "rev-parse",
    "--verify",
    "--end-of-options",
    revision + "^{commit}",
  ]);
  if (!isFullGitSha(commit)) throw Error("Invalid resolved Git commit");
  return commit.toLowerCase();
}
