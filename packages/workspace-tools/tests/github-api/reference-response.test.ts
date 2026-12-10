import { expect, test } from "vitest";
import { validateGitHubReferenceResponse } from "../../src/github-api/reference-response.js";

const sha = "a".repeat(40);
test("validates exact branch and annotated tag identities", () => {
  expect(
    validateGitHubReferenceResponse(
      { ref: "refs/heads/main", object: { sha, type: "commit" } },
      "refs/heads/main",
      "commit",
    ),
  ).toEqual({ ref: "refs/heads/main", sha, type: "commit" });
  expect(
    validateGitHubReferenceResponse(
      { ref: "refs/tags/v1", object: { sha, type: "tag" } },
      "refs/tags/v1",
    ),
  ).toMatchObject({ sha, type: "tag" });
});
test("rejects mismatched references, object types and incomplete SHAs", () => {
  for (const value of [
    null,
    { ref: "refs/heads/other", object: { sha, type: "commit" } },
    { ref: "refs/heads/main", object: { sha, type: "tag" } },
    { ref: "refs/heads/main", object: { sha: "abc", type: "commit" } },
  ])
    expect(() =>
      validateGitHubReferenceResponse(value, "refs/heads/main", "commit"),
    ).toThrow("Invalid GitHub reference response");
});
