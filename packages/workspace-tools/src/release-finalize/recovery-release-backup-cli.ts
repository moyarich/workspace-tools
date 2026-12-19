import { Command, Argument } from "commander";
import { readFileSync } from "node:fs";
import { prepareRecoveryReleaseBackup } from "./recovery-release-backup.js";

/** Prepare recovery backup metadata from a release record on stdin. */
export function createRecoveryReleaseBackupCommand(): Command {
  return new Command("recovery-release-backup")
    .argument("<tag>")
    .addArgument(new Argument("<operation>").choices(["reset", "restore"]))
    .option("--dry-run")
    .option("--skip-finalized")
    .action(
      (
        tag: string,
        operation: "reset" | "restore",
        options: { dryRun?: boolean; skipFinalized?: boolean },
      ) => {
        const release = JSON.parse(readFileSync(0, "utf8"));
        console.log(
          JSON.stringify(
            prepareRecoveryReleaseBackup(
              release,
              tag,
              operation,
              options.dryRun === true,
              options.skipFinalized === true,
            ),
          ),
        );
      },
    );
}
