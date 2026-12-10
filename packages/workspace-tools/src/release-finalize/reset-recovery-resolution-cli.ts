import { appendActionOutputs } from "../github-actions/outputs.js";
import { Command } from "commander";
import { appendActionSummary } from "../github-actions/summary.js";
import { repositoryRoot } from "../workspace/workspace.js";
import { readRecoveryActionInput } from "./recovery-input.js";
import { resolveResetRecovery } from "./reset-recovery-resolution.js";
import { resetRecoveryOutputs } from "./recovery-outputs.js";
import {
  renderRecoveryRegistryReport,
  renderResetBlockedReport,
} from "./recovery-report.js";

/** Resolve reset action inputs using the installed package. */
export function createResetRecoveryResolutionCommand(): Command {
  return new Command("reset-recovery-resolution").action(() => {
    const env = process.env;
    const { input, output } = readRecoveryActionInput(env, repositoryRoot());
    const outcome = resolveResetRecovery(input);
    const dryRun = input.dryRun;
    appendActionSummary(
      renderRecoveryRegistryReport(outcome.registry, true),
      env,
    );
    if (outcome.state === "blocked") {
      if (!dryRun)
        throw Error(
          "Reset cannot unpublish a version already distributed through a package registry. Publish a newer version instead.",
        );
      appendActionOutputs(output, { blocked: "true" });
      appendActionSummary(renderResetBlockedReport(), env);
      return;
    }
    appendActionOutputs(output, {
      blocked: "false",
      ...resetRecoveryOutputs(outcome.result),
    });
  });
}
