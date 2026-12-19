/** Minimal GitHub pull request fields required for repository approval routing. */
export interface RepositoryPreparationPull {
  number: number;
  merged_at: string | null;
  merge_commit_sha: string | null;
  base: { ref: string };
  head: { ref: string; repo: { full_name: string } | null };
}

/** Require a complete immutable commit identity. */
export function requireCommitSha(value: string): string {
  if (!/^[a-f0-9]{40}$/.test(value)) throw Error("Expected a full commit SHA");
  return value;
}

/** Select only an unambiguous same-repository preparation merge at the exact commit. */
export function selectRepositoryPreparation(
  pulls: RepositoryPreparationPull[],
  repository: string,
  sha: string,
): RepositoryPreparationPull | undefined {
  requireCommitSha(sha);
  const matches = pulls.filter(
    (pull) =>
      pull.merged_at &&
      pull.merge_commit_sha === sha &&
      pull.base.ref === "main" &&
      pull.head.repo?.full_name === repository &&
      /^release\/repository-\d+$/.test(pull.head.ref),
  );
  if (matches.length > 1) throw Error("Ambiguous repository preparation merge");
  return matches[0];
}

/** Reject publication against an unexpected event or live branch revision. */
export function verifyRepositoryRevision(
  expected: string,
  eventSha: string,
  ref: string,
  liveSha: string,
): string {
  requireCommitSha(expected);
  if (
    ref !== "refs/heads/main" ||
    eventSha !== expected ||
    liveSha !== expected
  )
    throw Error("Repository release requires the exact current main revision");
  return expected;
}
