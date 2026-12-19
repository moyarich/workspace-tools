import { expect, test } from "vitest";
import { renderPackageReviewBody } from "../../src/prepare-release/package-review-body.js";
import { renderPreparationSummary } from "../../src/prepare-release/preparation-summary.js";
import { resolvePreparationReportingConfiguration } from "../../src/prepare-release/preparation-reporting-configuration.js";
import type { PreparationManifest } from "../../src/prepare-release/preparation-report-types.js";

const manifest: PreparationManifest = {
  schemaVersion: 1,
  packages: [
    {
      name: "sample",
      directory: ".",
      currentVersion: "1.0.0",
      version: "1.1.0",
    },
  ],
  changedFiles: [],
};
const config = resolvePreparationReportingConfiguration({
  MODE: "bump",
  BUMP: "minor",
  CHANGELOG_OUTPUT: "file",
  DRY_RUN: "true",
});

test("review reports verified unpublished packages without environment access", () => {
  const body = renderPackageReviewBody({
    packages: manifest.packages,
    report: null,
    published: { sample: null },
    config,
    runUrl: "https://github.com/example/repo/actions/runs/1",
  });
  expect(body).toContain("| sample | Unpublished | 1.0.0 | 1.1.0 |");
  expect(body).toContain("<!-- release-preparation:start -->");
  expect(body).toContain("Changelog generation was not requested.");
});
test("summary renders explicit files and dry-run intent", () => {
  const summary = renderPreparationSummary({
    manifest,
    report: null,
    config,
    files: ["package.json", "x|y"],
    notes: "Reviewed notes",
  });
  expect(summary).toContain("Yes — no PR");
  expect(summary).toContain("x&#124;y");
  expect(summary).toContain("Reviewed notes");
});
test("rejects invalid reporting configuration", () => {
  expect(() =>
    resolvePreparationReportingConfiguration({ CHANGELOG_OUTPUT: "bad" }),
  ).toThrow("Invalid changelog output");
});
