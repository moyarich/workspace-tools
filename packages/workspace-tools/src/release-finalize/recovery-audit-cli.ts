import { appendActionSummary } from "../github-actions/summary.js";
import { formatActionAnnotation } from "../github-actions/annotations.js";
import { requireActionBoolean } from "../github-actions/environment.js";
import { Argument, Command } from "commander";
import { writeFileSync } from "node:fs";
import {
  createRecoveryBeforeSnapshot,
  observeRecoveryAudit,
  type RecoveryAuditOperation,
} from "./recovery-audit.js";
import {
  renderRecoveryBeforeAudit,
  renderRecoveryAfterAudit,
} from "./recovery-audit-report.js";

/** Capture recovery artifacts and summaries using the shared API transport. */
export function createRecoveryAuditCommand(): Command {
  return new Command("recovery-audit")
    .addArgument(new Argument("<phase>").choices(["before", "after"]))
    .argument("<repository>")
    .argument("<tag>")
    .addArgument(new Argument("<operation>").choices(["reset", "restore"]))
    .option("--dry-run <value>", "Preview state", "true")
    .option("--resolve-result <value>", "Resolution result", "unknown")
    .action(
      (
        phase: "before" | "after",
        repository: string,
        tag: string,
        operation: RecoveryAuditOperation,
        options: { dryRun: string; resolveResult: string },
      ) => {
        const dryRun = requireActionBoolean(options.dryRun, "dry-run");
        const observation = observeRecoveryAudit(repository, tag);
        if (phase === "before") {
          const snapshot = createRecoveryBeforeSnapshot(observation);
          writeFileSync(
            "before.json",
            JSON.stringify(snapshot, null, 2) + "\n",
          );
          if (operation === "restore")
            appendActionSummary(renderRecoveryBeforeAudit(snapshot));
        } else {
          const { snapshot, warnings } = observation;
          writeFileSync("after.json", JSON.stringify(snapshot, null, 2) + "\n");
          appendActionSummary(
            renderRecoveryAfterAudit(
              snapshot,
              operation,
              dryRun,
              options.resolveResult,
            ),
          );
          for (const warning of warnings)
            console.warn(formatActionAnnotation("warning", warning));
        }
      },
    );
}
