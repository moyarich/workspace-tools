import { Command } from "commander";
import {
  createReleaseResetApi,
  executeReleaseReset,
} from "./release-reset-operation.js";

/** Execute guarded reset using the installed Workspace Tools package. */
export function createReleaseResetOperationCommand(): Command {
  return new Command("release-reset-operation")
    .argument("<repository>")
    .argument("<tag>")
    .argument("<release-id>")
    .option("--dry-run <value>", "Preview only", "true")
    .action(
      (
        repository: string,
        tag: string,
        releaseId: string,
        options: { dryRun: string },
      ) => {
        if (!["true", "false"].includes(options.dryRun))
          throw Error("Invalid dry-run value");
        const result = executeReleaseReset(
          createReleaseResetApi(repository),
          tag,
          releaseId,
          options.dryRun === "true",
        );
        console.log("::notice::Release reset: " + result);
      },
    );
}
