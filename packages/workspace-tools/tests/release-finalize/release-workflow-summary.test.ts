import { expect, test } from "vitest";
import {
  renderGitHubReleaseSummary,
  renderNpmPreparationSummary,
} from "../../src/release-finalize/release-workflow-summary.js";
import { validateNpmPreparationInput } from "../../src/prepare-release/npm-preparation-input.js";

test("rejects invalid npm preparation input before mutation", () => {
  expect(() => validateNpmPreparationInput("exact", "patch", "bad")).toThrow(
    "valid exact version",
  );
  expect(() => validateNpmPreparationInput("bump", "minor", "")).not.toThrow();
});
test("renders previews and escapes dynamic values", () => {
  expect(
    renderGitHubReleaseSummary({
      DRY_RUN: "true",
      TAG_CONFLICT: "true",
      RELEASE_NAME: "a|b",
    }),
  ).toContain("a&#124;b");
  expect(
    renderGitHubReleaseSummary({ DRY_RUN: "true", TAG_CONFLICT: "true" }),
  ).toContain("not mutated");
  expect(renderNpmPreparationSummary({})).toContain("not created");
});
