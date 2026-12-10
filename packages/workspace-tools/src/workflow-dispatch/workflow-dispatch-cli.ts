import { Command } from "commander";
import { runWorkflowDispatchAction } from "./workflow-dispatch.js";

/** Construct the workflow-dispatch command. */
export function createWorkflowDispatchCommand(): Command {
  return new Command("workflow-dispatch").action(() =>
    runWorkflowDispatchAction(),
  );
}
