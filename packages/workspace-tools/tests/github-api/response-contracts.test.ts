import { expect, test } from "vitest";
import {
  githubApiPaginationArgs,
  parseGitHubApiPages,
} from "../../src/github-api/pagination.js";
import { githubApiHttpStatus } from "../../src/github-api/http-error.js";

test("requires a complete page envelope and preserves record order", () => {
  expect(parseGitHubApiPages("[[]]")).toEqual([[]]);
  expect(parseGitHubApiPages("[[1],[2,3]]")).toEqual([[1], [2, 3]]);
  for (const value of ["[]", "{}", "[null]", "[[],{}]", "invalid"])
    expect(() => parseGitHubApiPages(value)).toThrow();
  expect(githubApiPaginationArgs("repos/o/r/tags")).toEqual([
    "api",
    "--paginate",
    "--slurp",
    "repos/o/r/tags",
  ]);
  expect(() => githubApiPaginationArgs("--help")).toThrow();
});

test("classifies explicit CLI HTTP failures without guessing from other errors", () => {
  for (const status of [401, 403, 404, 429, 500])
    expect(
      githubApiHttpStatus({
        stderr: Buffer.from("gh: Failure (HTTP " + status + ")\n"),
      }),
    ).toBe(status);
  for (const stderr of [
    "HTTP 404",
    "not found",
    "some text (HTTP 404)",
    "gh: Failure (HTTP 404)\nother failure",
  ])
    expect(githubApiHttpStatus({ stderr })).toBeUndefined();
  expect(githubApiHttpStatus(null)).toBeUndefined();
});
