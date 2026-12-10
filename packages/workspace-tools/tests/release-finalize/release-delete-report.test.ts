import { expect, test } from "vitest";
import {
  readReleaseDeleteReportEnv,
  renderReleaseDeleteReport,
} from "../../src/release-finalize/release-delete-report.js";

test("preview never reports removed drafts", () => {
  const report = readReleaseDeleteReportEnv({
    DRY_RUN: "true",
    SUMMARY_RELEASE_DRAFT: "true",
    VERIFY_RESULT: "true",
    TAG_QUERY: "a|b\n<script>",
  });
  const output = renderReleaseDeleteReport(report);
  expect(output).toContain("| Drafts removed | 0 |");
  expect(output).toContain("| Cleanup | preview only |");
  expect(output).toContain("a&#124;b &#60;script&#62;");
});

test("reports verified draft cleanup and defaults unresolved metadata", () => {
  const report = readReleaseDeleteReportEnv({
    DRY_RUN: "false",
    SUMMARY_RELEASE_DRAFT: "true",
    VERIFY_RESULT: "true",
    JOB_RESULT: "success",
  });
  const output = renderReleaseDeleteReport(report);
  expect(output).toContain("| Drafts removed | 1 |");
  expect(output).toContain("| Resolved tag | none |");
  expect(output).toContain("| Cleanup verified | true |");
});
