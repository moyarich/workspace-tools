import { describe, expect, it } from "vitest";
import {
  validateReleaseInputs,
  verifyReviewedDraft,
  verifyReleaseBranch,
} from "../../src/release-publication/publication-guards.ts";
describe("publication guards", () => {
  const release = { id: 123, draft: true, body: "Reviewed notes\n" };
  it("accepts only the reviewed draft and permits trailing whitespace normalization", () => {
    expect(() =>
      verifyReviewedDraft(release, "123", "Reviewed notes"),
    ).not.toThrow();
    expect(() => verifyReviewedDraft(null, "123", "Reviewed notes")).toThrow();
    expect(() =>
      verifyReviewedDraft(
        { ...release, draft: false },
        "123",
        "Reviewed notes",
      ),
    ).toThrow();
    expect(() =>
      verifyReviewedDraft(release, "124", "Reviewed notes"),
    ).toThrow();
    expect(() =>
      verifyReviewedDraft(
        { ...release, body: "Changed" },
        "123",
        "Reviewed notes",
      ),
    ).toThrow();
    expect(() => verifyReviewedDraft(null, "", "")).not.toThrow();
  });
  it("rejects stale or invalid branch revisions", () => {
    const sha = "a".repeat(40);
    expect(() => verifyReleaseBranch(sha, sha)).not.toThrow();
    expect(() => verifyReleaseBranch(sha, "b".repeat(40))).toThrow();
    expect(() => verifyReleaseBranch("main", "main")).toThrow();
  });
});

describe("release input validation", () => {
  const valid = {
    TARGET_SCOPE: "repository",
    ARTIFACT_TYPE: "none",
    VERSION: "1.2.3",
    RELEASE_TAG: "v1.2.3",
    RELEASE_NAME: "Repository",
    EXISTING_DRAFT_ID: "123",
    EXPECTED_DRAFT_BODY: "Reviewed notes",
    EXPECTED_BRANCH: "main",
    CREATE_TAG: "true",
    DRAFT: "false",
  };
  it("requires explicit repository publication safeguards", () => {
    expect(() => validateReleaseInputs(valid, false)).not.toThrow();
    for (const changes of [
      { ARTIFACT_TYPE: "npm" },
      { RELEASE_TAG: "package@1.2.3" },
      { EXISTING_DRAFT_ID: "" },
      { EXPECTED_DRAFT_BODY: "" },
      { EXPECTED_BRANCH: "" },
      { CREATE_TAG: "false" },
      { TARGET_SCOPE: "" },
      { VERSION: "v1.2.3" },
      { EXISTING_DRAFT_ID: "abc" },
      { RELEASE_NAME: "" },
      { UPDATE_MAJOR_TAG: "true" },
    ])
      expect(() =>
        validateReleaseInputs({ ...valid, ...changes }, false),
      ).toThrow();
  });
  it("preserves package and legacy callers and requires a content source", () => {
    for (const type of ["npm", "vscode", "browser"])
      expect(() =>
        validateReleaseInputs(
          { ...valid, TARGET_SCOPE: "package", ARTIFACT_TYPE: type },
          false,
        ),
      ).not.toThrow();
    expect(() =>
      validateReleaseInputs(
        { ...valid, TARGET_SCOPE: "", ARTIFACT_TYPE: "" },
        false,
      ),
    ).not.toThrow();
    const draft = {
      ...valid,
      DRAFT: "true",
      EXISTING_DRAFT_ID: "",
      EXPECTED_DRAFT_BODY: "",
    };
    expect(() => validateReleaseInputs(draft, false)).toThrow("Changelog");
    expect(() => validateReleaseInputs(draft, true)).not.toThrow();
    expect(() =>
      validateReleaseInputs({ ...draft, RELEASE_NOTES: "Notes" }, false),
    ).not.toThrow();
  });
});
