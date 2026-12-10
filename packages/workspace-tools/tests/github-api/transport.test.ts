import { expect, test, vi } from "vitest";
import { execFileSync } from "node:child_process";
import {
  executeGitHubApi,
  githubRepositoryPath,
} from "../../src/github-api/transport.js";

vi.mock("node:child_process", () => ({ execFileSync: vi.fn(() => "{}") }));

test("shares bounded API command execution without invoking a shell", () => {
  expect(executeGitHubApi(["api", "repos/owner/repo"])).toBe("{}");
  expect(execFileSync).toHaveBeenCalledWith("gh", ["api", "repos/owner/repo"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
  expect(() => executeGitHubApi(["auth", "status"])).toThrow(
    "Expected a GitHub API command",
  );
});

test("rejects malformed repository identities and traversal segments", () => {
  expect(githubRepositoryPath("owner/my.repo")).toBe("repos/owner/my.repo");
  for (const invalid of [
    "owner",
    "owner/repo/extra",
    "../repo",
    "owner/..",
    "owner/repo?x=1",
  ])
    expect(() => githubRepositoryPath(invalid)).toThrow(
      "Invalid GitHub repository",
    );
});
