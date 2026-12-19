import { expect, test } from "vitest";
import { githubApiRequestHeaders } from "../../src/github-api/request-headers.js";

test("shares authenticated REST headers and adds content type only for JSON requests", () => {
  expect(githubApiRequestHeaders("read-token")).toEqual({
    Authorization: "Bearer read-token",
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  });
  expect(githubApiRequestHeaders("write-token", true)).toMatchObject({
    Authorization: "Bearer write-token",
    "Content-Type": "application/json",
  });
});
