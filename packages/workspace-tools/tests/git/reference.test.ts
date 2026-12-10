import { expect, test, vi } from "vitest";
import { isFullGitSha, resolveGitCommit } from "../../src/git/reference.js";

test("peels a revision to a full normalized commit", () => {
  const git = vi.fn(() => "A".repeat(40));
  expect(resolveGitCommit(git, "refs/tags/pkg@1")).toBe("a".repeat(40));
  expect(git).toHaveBeenCalledWith([
    "rev-parse",
    "--verify",
    "--end-of-options",
    "refs/tags/pkg@1^{commit}",
  ]);
});

test("rejects options, invalid revisions and malformed Git responses", () => {
  const git = vi.fn(() => "short");
  for (const revision of ["", "--help", "tag\nnext"])
    expect(() => resolveGitCommit(git, revision)).toThrow(
      "Invalid Git revision",
    );
  expect(git).not.toHaveBeenCalled();
  expect(() => resolveGitCommit(git, "HEAD")).toThrow(
    "Invalid resolved Git commit",
  );
  expect(isFullGitSha(null)).toBe(false);
  expect(isFullGitSha("a".repeat(40))).toBe(true);
});
