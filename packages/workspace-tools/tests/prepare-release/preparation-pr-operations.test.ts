import { describe, expect, it } from "vitest";
import {
  createPreparationBranch,
  pushPreparationBranch,
  createPreparationPullRequest,
} from "../../src/prepare-release/preparation-pr-operations.ts";

describe("shared preparation PR operations", () => {
  it.each(["release/repository-123", "release/prepare-123"])(
    "creates and pushes %s through the credential helper",
    (branch) => {
      const calls: string[][] = [];
      const run = (file: string, args: string[]) => {
        calls.push([file, ...args]);
        return args[0] === "branch" ? branch : "";
      };
      createPreparationBranch(run, branch);
      pushPreparationBranch(run, branch, "prepare");
      expect(calls).toContainEqual(["git", "switch", "-c", branch]);
      expect(calls).toContainEqual(["git", "diff", "--cached", "--check"]);
      expect(calls).toContainEqual(["gh", "auth", "setup-git"]);
      expect(calls).toContainEqual([
        "git",
        "push",
        "origin",
        "HEAD:refs/heads/" + branch,
      ]);
    },
  );
  it("refuses unsafe branches and a mismatched checkout", () => {
    const calls: string[][] = [];
    const run = (file: string, args: string[]) => {
      calls.push([file, ...args]);
      return "main";
    };
    expect(() => createPreparationBranch(run, "main")).toThrow();
    expect(() =>
      pushPreparationBranch(run, "release/prepare-123", "prepare"),
    ).toThrow();
    expect(calls).toEqual([["git", "branch", "--show-current"]]);
  });
  it("preserves the review body and explicit base", () => {
    const calls: string[][] = [];
    const run = (file: string, args: string[]) => {
      calls.push([file, ...args]);
      return "https://github.com/owner/repo/pull/1";
    };
    const body =
      "<!-- release-preparation:start -->\nselection\n<!-- release-preparation:end -->";
    expect(
      createPreparationPullRequest(run, {
        repository: "owner/repo",
        base: "develop",
        branch: "release/prepare-123",
        title: "Prepare",
        body,
      }),
    ).toContain("/pull/1");
    expect(calls[0]).toEqual([
      "gh",
      "pr",
      "create",
      "--repo",
      "owner/repo",
      "--base",
      "develop",
      "--head",
      "release/prepare-123",
      "--title",
      "Prepare",
      "--body",
      body,
    ]);
  });
});
