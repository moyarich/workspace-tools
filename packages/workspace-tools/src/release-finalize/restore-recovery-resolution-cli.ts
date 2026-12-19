import { appendActionOutputs } from "../github-actions/outputs.js";
import { requireActionBoolean } from "../github-actions/environment.js";
import { Command } from "commander";
import { appendActionSummary } from "../github-actions/summary.js";
import { repositoryRoot } from "../workspace/workspace.js";
import { readRecoveryActionInput } from "./recovery-input.js";
import { resolveRestoreRecovery } from "./restore-recovery-resolution.js";
import { restoreRecoveryOutputs } from "./recovery-outputs.js";
import {
  renderRestoreMismatchReport,
  renderRestoreRecoveryReport,
} from "./recovery-report.js";

/** Resolve restore action inputs through native package functions. */
export function createRestoreRecoveryResolutionCommand(): Command {
  return new Command("restore-recovery-resolution").action(() => {
    const env = process.env;
    const { input, output } = readRecoveryActionInput(env, repositoryRoot());
    const outcome = resolveRestoreRecovery({
      ...input,
      source: env.RESTORE_SOURCE ?? "",
      skipFinalized: requireActionBoolean(
        env.ACTION_SKIP_FINALIZED,
        "skip-finalized",
      ),
    });
    if (outcome.state === "mismatch") {
      appendActionSummary(renderRestoreMismatchReport(outcome.attempts), env);
      throw Error("Restore source does not match any published copy");
    }
    appendActionOutputs(output, restoreRecoveryOutputs(outcome.result));
    appendActionSummary(renderRestoreRecoveryReport(outcome.result), env);
  });
}
