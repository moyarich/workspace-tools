import { appendActionSummary } from "../github-actions/summary.js";
import { Argument, Command } from "commander";
import { readFileSync } from "node:fs";
import {
  renderReleaseDeleteReport,
  readReleaseDeleteReportEnv,
} from "./release-delete-report.js";
import {
  renderRecoveryRegistryReport,
  renderRecoveryStageResult,
  renderResetBlockedReport,
  renderRestoreMismatchReport,
  renderRestoreRecoveryReport,
} from "./recovery-report.js";

/** Render recovery summaries from structured input on stdin. */
export function createRecoveryReportCommand(): Command {
  return new Command("recovery-report")
    .addArgument(
      new Argument("<report>").choices([
        "reset-registry",
        "reset-blocked",
        "restore-mismatch",
        "restore",
        "delete",
        "reset-result",
        "restore-result",
      ]),
    )
    .action((report: string) => {
      if (report === "reset-result" || report === "restore-result") {
        const env = process.env;
        const result = renderRecoveryStageResult(
          report === "reset-result" ? "reset" : "restore",
          {
            dryRun: env.DRY_RUN === "true",
            resolved: env.RESOLVE_RESULT ?? "",
            blocked: env.BLOCKED === "true",
            auditFinalized: env.AUDIT_FINALIZED === "true",
            skipFinalized: env.SKIP_FINALIZED === "true",
            reset: env.RESET_RESULT,
            deleted: env.DELETE_RESULT,
            restored: env.RESTORE_RESULT,
            drafted: env.DRAFT_RESULT,
            seedSha: env.SEED_SHA,
            suggestedSeedSha: env.SUGGESTED_SEED_SHA,
          },
        );
        appendActionSummary(result.summary);
        if (!result.success) process.exitCode = 1;
        return;
      }
      if (report === "reset-blocked") {
        process.stdout.write(renderResetBlockedReport());
        return;
      }
      if (report === "delete") {
        process.stdout.write(
          renderReleaseDeleteReport(readReleaseDeleteReportEnv(process.env)),
        );
        return;
      }
      const input = JSON.parse(readFileSync(0, "utf8"));
      const output =
        report === "reset-registry"
          ? renderRecoveryRegistryReport(input, true)
          : report === "restore-mismatch"
            ? renderRestoreMismatchReport(input)
            : renderRestoreRecoveryReport(input);
      process.stdout.write(output);
    });
}
