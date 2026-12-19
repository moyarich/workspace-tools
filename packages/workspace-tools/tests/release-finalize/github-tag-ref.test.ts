import { expect, test } from "vitest";
import {
  lookupGitHubTagRef,
  requireKnownGitHubTagRef,
} from "../../src/release-finalize/github-tag-ref.js";

const repo = "owner/repo";
const tag = "@scope/pkg@1.0.0";
const sha = "a".repeat(40);

test("encodes exact reference and verifies returned identity", () => {
  expect(
    lookupGitHubTagRef(repo, tag, (path) => {
      expect(path).toBe("repos/owner/repo/git/ref/tags/%40scope%2Fpkg%401.0.0");
      return JSON.stringify({ ref: "refs/tags/" + tag, object: { sha } });
    }),
  ).toEqual({ state: "present", sha });
});

test("only explicit HTTP 404 confirms absence", () => {
  const fail = (stderr: string) => () => {
    throw Object.assign(Error("gh failed"), { stderr });
  };
  expect(
    lookupGitHubTagRef(repo, tag, fail("gh: Not Found (HTTP 404)\n")),
  ).toEqual({ state: "absent" });
  for (const message of [
    "not found",
    "gh: Forbidden (HTTP 403)",
    "HTTP 404 in unrelated text",
  ]) {
    const result = lookupGitHubTagRef(repo, tag, fail(message));
    expect(result.state).toBe("unknown");
    expect(() => requireKnownGitHubTagRef(result)).toThrow("state is unknown");
  }
});

test("malformed or mismatched responses are unknown", () => {
  for (const response of [
    "bad json",
    "{}",
    JSON.stringify({ ref: "refs/tags/other", object: { sha } }),
  ]) {
    expect(lookupGitHubTagRef(repo, tag, () => response).state).toBe("unknown");
  }
});
