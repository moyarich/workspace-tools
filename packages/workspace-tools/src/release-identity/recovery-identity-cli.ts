import { Command, Argument } from "commander";
import { resolveRecoveryIdentity } from "./recovery-identity.js";

/** Create the recovery identity command shared by reset and restore. */
export function createRecoveryIdentityCommand(): Command {
  return new Command("recovery-identity")
    .argument("<package-name>")
    .argument("<package-directory>")
    .argument("<version>")
    .argument("<custom-tag-prefix>")
    .addArgument(
      new Argument("<match-mode>").choices(["package-json", "exact"]),
    )
    .argument("<exact-tag>")
    .action(
      (
        packageName: string,
        packageDirectory: string,
        version: string,
        customTagPrefix: string,
        matchMode: string,
        exactTag: string,
      ) => {
        console.log(
          JSON.stringify(
            resolveRecoveryIdentity({
              packageName,
              packageDirectory,
              version,
              customTagPrefix,
              matchMode,
              exactTag,
            }),
          ),
        );
      },
    );
}
