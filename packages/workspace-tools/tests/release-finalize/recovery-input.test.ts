import { requireActionBoolean } from "../../src/github-actions/environment.js";
import { expect, test } from "vitest";
import {
  readRecoveryActionInput,
  validateRecoveryInput,
} from "../../src/release-finalize/recovery-input.js";

const env = {
  ACTION_REPOSITORY: "owner/repo",
  GH_REPO: "owner/repo",
  PACKAGE_SELECTOR: ".",
  MATCH_MODE: "package-json",
  ACTION_DRY_RUN: "true",
  GITHUB_OUTPUT: "outputs",
  GITHUB_STEP_SUMMARY: "summary",
};

test("parses shared reset and restore inputs without changing action output paths", () => {
  expect(readRecoveryActionInput(env, ".")).toEqual({
    input: {
      root: ".",
      repository: "owner/repo",
      selector: ".",
      matchMode: "package-json",
      exactTag: "",
      customTagPrefix: "",
      dryRun: true,
    },
    output: "outputs",
    summary: "summary",
  });
});

test("rejects inconsistent identities, missing exact tags and invalid flags", () => {
  for (const change of [
    { GH_REPO: "other/repo" },
    { MATCH_MODE: "exact" },
    { PACKAGE_SELECTOR: "../outside" },
    { ACTION_DRY_RUN: "yes" },
    { EXACT_TAG: "tag\nother" },
    { GITHUB_OUTPUT: "" },
  ])
    expect(() => readRecoveryActionInput({ ...env, ...change }, ".")).toThrow();
  expect(() => requireActionBoolean(undefined, "skip-finalized")).toThrow();
  expect(() =>
    validateRecoveryInput({
      ...readRecoveryActionInput(env, ".").input,
      repository: "../repo",
    }),
  ).toThrow();
});
