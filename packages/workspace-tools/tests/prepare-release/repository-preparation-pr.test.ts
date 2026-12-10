import { describe, expect, it } from "vitest";
import { openRepositoryPreparationPr } from "../../src/prepare-release/repository-preparation-pr.ts";
const sha = "a".repeat(40);
const options = { repository: "owner/repo", runId: "123", version: "1.2.3" };
function fixture(
  status = " M package.json",
  live = sha,
  files = "package.json\npackage-lock.json",
) {
  const calls: string[][] = [];
  const run = (file: string, args: string[]) => {
    calls.push([file, ...args]);
    if (args[0] === "rev-parse") return sha;
    if (args[0] === "branch") return "release/repository-123";
    if (args[0] === "api") return live;
    if (args[0] === "status") return status;
    if (args[0] === "diff" && args[1] === "--name-only") return files;
    if (args[0] === "pr") return "https://github.com/owner/repo/pull/1";
    return "";
  };
  return { calls, run };
}
describe("repository preparation PR", () => {
  it("creates only a review branch and PR using the credential helper", () => {
    const { calls, run } = fixture();
    expect(openRepositoryPreparationPr(options, run).status).toBe("opened");
    expect(calls).toContainEqual([
      "git",
      "push",
      "origin",
      "HEAD:refs/heads/release/repository-123",
    ]);
    expect(calls).toContainEqual(["gh", "auth", "setup-git"]);
    expect(
      calls.some(
        (c) => c.includes("tag") || c.includes("release") || c[0] === "npm",
      ),
    ).toBe(false);
  });
  it("does not write when unchanged or stale", () => {
    const unchanged = fixture("");
    expect(openRepositoryPreparationPr(options, unchanged.run).status).toBe(
      "unchanged",
    );
    expect(unchanged.calls).toHaveLength(3);
    const stale = fixture(" M package.json", "b".repeat(40));
    expect(() => openRepositoryPreparationPr(options, stale.run)).toThrow();
    expect(stale.calls).toHaveLength(2);
  });
  it("opens a review PR without version changes when explicitly requested", () => {
    const { calls, run } = fixture("");
    const markers: string[][] = [];
    expect(
      openRepositoryPreparationPr(
        { ...options, forcePr: true },
        run,
        (version, runId) => {
          markers.push([version, runId]);
        },
      ).status,
    ).toBe("opened");
    expect(markers).toEqual([["1.2.3", "123"]]);
    expect(calls).toContainEqual([
      "git",
      "add",
      "--",
      ".github/release-review.md",
    ]);
  });
  it("rejects unrelated changed files before mutation", () => {
    const { calls, run } = fixture(" M README.md", sha, "README.md");
    expect(() => openRepositoryPreparationPr(options, run)).toThrow(
      "Unexpected",
    );
    expect(calls).toHaveLength(4);
  });
});
