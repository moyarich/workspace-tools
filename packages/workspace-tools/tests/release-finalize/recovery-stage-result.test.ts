import { expect, test } from "vitest";
import { renderRecoveryStageResult } from "../../src/release-finalize/recovery-report.js";

test("blocked reset previews and finalized restore audits succeed without mutation", () => {
  expect(
    renderRecoveryStageResult("reset", {
      dryRun: true,
      blocked: true,
      resolved: "success",
    }).success,
  ).toBe(true);
  expect(
    renderRecoveryStageResult("restore", {
      dryRun: false,
      auditFinalized: true,
      skipFinalized: true,
      resolved: "success",
    }).success,
  ).toBe(true);
});
test("incomplete restore does not claim successful recovery", () => {
  const result = renderRecoveryStageResult("restore", {
    dryRun: false,
    resolved: "success",
    deleted: "failure",
    restored: "skipped",
    drafted: "skipped",
  });
  expect(result.success).toBe(false);
  expect(result.summary).toContain("Recovery incomplete");
  expect(result.summary).not.toContain("Recovery completed");
});
