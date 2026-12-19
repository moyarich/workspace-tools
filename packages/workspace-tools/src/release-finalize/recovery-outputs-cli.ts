import { serializeActionOutputs } from "../github-actions/outputs.js";
import { Argument, Command } from "commander";
import { readFileSync } from "node:fs";
import {
  resetRecoveryOutputs,
  restoreRecoveryOutputs,
} from "./recovery-outputs.js";

/** Convert a structured recovery resolution into GitHub action outputs. */
export function createRecoveryOutputsCommand(): Command {
  return new Command("recovery-outputs")
    .addArgument(new Argument("<operation>").choices(["reset", "restore"]))
    .action((operation: "reset" | "restore") => {
      const input = JSON.parse(readFileSync(0, "utf8"));
      process.stdout.write(
        serializeActionOutputs(
          operation === "reset"
            ? resetRecoveryOutputs(input)
            : restoreRecoveryOutputs(input),
        ),
      );
    });
}
