import { expect, test, vi } from "vitest";
import { execFileSync } from "node:child_process";
import {
  executeGitHubApi,
  executeGitHubApiBinary,
} from "../../src/github-api/transport.js";

vi.mock("node:child_process", () => ({
  execFileSync: vi.fn((_command, _args, options) =>
    options.encoding === "utf8" ? "{}" : Buffer.from([0, 255, 128]),
  ),
}));

test("supports JSON request bodies and repository working directories", () => {
  const args = [
    "api",
    "--method",
    "POST",
    "repos/o/r/releases",
    "--input",
    "-",
  ];
  expect(executeGitHubApi(args, { cwd: "/repo", input: "{}" })).toBe("{}");
  expect(execFileSync).toHaveBeenCalledWith(
    "gh",
    args,
    expect.objectContaining({
      cwd: "/repo",
      input: "{}",
      stdio: ["pipe", "pipe", "pipe"],
      encoding: "utf8",
    }),
  );
});

test("preserves raw asset bytes and caller buffer limits", () => {
  const args = ["api", "repos/o/r/releases/assets/1"];
  expect(
    executeGitHubApiBinary(args, { maxBuffer: 128 * 1024 * 1024 }),
  ).toEqual(Buffer.from([0, 255, 128]));
  expect(execFileSync).toHaveBeenCalledWith("gh", args, {
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 128 * 1024 * 1024,
  });
});
