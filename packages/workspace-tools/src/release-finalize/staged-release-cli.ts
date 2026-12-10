import { Argument, Command } from "commander";
import { appendActionSummary } from "../github-actions/summary.js";
import { queryPublication } from "../release-publication/query-publication.js";
import { createStagedReleaseApi } from "./staged-release-api.js";
import { runStagedReleaseBatch } from "./staged-release-batch.js";
import {
  readStagedReleaseInput,
  type StagedReleaseOperation,
} from "./staged-release-input.js";
import { markStagedReleasePending } from "./staged-release-pending.js";

/** Adapt runner inputs and results to the staged release operations. */
export async function runStagedRelease(operation: StagedReleaseOperation) {
  const env = process.env;
  const input = readStagedReleaseInput(operation, env);
  const api = createStagedReleaseApi(input.repository);
  if (input.operation === "mark") {
    await markStagedReleasePending(input, api);
    return;
  }
  const result = await runStagedReleaseBatch(
    input,
    api,
    (info, target) => queryPublication(info, target, env),
    {
      log: console.log,
      error: console.error,
      summary: (message) => appendActionSummary(message, env),
    },
  );
  if (result.failed) process.exitCode = 1;
}

/** Create the staged-release finalization command. */
export function createFinalizeStagedReleasesCommand(): Command {
  return new Command("finalize-staged-releases")
    .description(
      "Finalize verified staged releases or record pending publication",
    )
    .addArgument(new Argument("<operation>").choices(["finalize", "mark"]))
    .action(runStagedRelease);
}
