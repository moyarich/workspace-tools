import { describe, expect, it } from "vitest";
import {
  requireCommitSha,
  selectRepositoryPreparation,
  verifyRepositoryRevision,
} from "../../src/prepare-release/repository-release-routing.ts";
const sha = "a".repeat(40);
const repo = "owner/repo";
const pull = {
  number: 1,
  merged_at: "2026-12-05T00:00:00Z",
  merge_commit_sha: sha,
  base: { ref: "main" },
  head: { ref: "release/repository-123", repo: { full_name: repo } },
};
describe("repository approval routing", () => {
  it("routes only exact same-repository preparation merges", () => {
    expect(selectRepositoryPreparation([pull], repo, sha)).toEqual(pull);
    expect(
      selectRepositoryPreparation([{ ...pull, merged_at: null }], repo, sha),
    ).toBeUndefined();
    expect(
      selectRepositoryPreparation(
        [{ ...pull, merge_commit_sha: "b".repeat(40) }],
        repo,
        sha,
      ),
    ).toBeUndefined();
    expect(
      selectRepositoryPreparation(
        [{ ...pull, head: { ...pull.head, repo: { full_name: "fork/repo" } } }],
        repo,
        sha,
      ),
    ).toBeUndefined();
    expect(
      selectRepositoryPreparation(
        [{ ...pull, head: { ...pull.head, ref: "release/prepare-123" } }],
        repo,
        sha,
      ),
    ).toBeUndefined();
    expect(() =>
      selectRepositoryPreparation([pull, { ...pull, number: 2 }], repo, sha),
    ).toThrow("Ambiguous");
  });
  it("rejects partial SHAs, wrong branches and stale revisions", () => {
    expect(requireCommitSha(sha)).toBe(sha);
    expect(() => requireCommitSha("main")).toThrow();
    expect(verifyRepositoryRevision(sha, sha, "refs/heads/main", sha)).toBe(
      sha,
    );
    expect(() =>
      verifyRepositoryRevision(sha, sha, "refs/heads/main", "b".repeat(40)),
    ).toThrow();
    expect(() =>
      verifyRepositoryRevision(sha, sha, "refs/heads/dev", sha),
    ).toThrow();
  });
});
