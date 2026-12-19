import { Command } from "commander";
import { runVerifyWorkflowRunsAction } from "./verify-workflow-runs.js";

/** Construct the verify-workflow-runs command. */
export function createVerifyWorkflowRunsCommand(): Command {
  return new Command("verify-workflow-runs").action(() =>
    runVerifyWorkflowRunsAction(),
  );
}
