import { Command } from "commander";
import { resolveRemoteRecoveryPackage } from "./remote-recovery-package.js";

/** Discover package identity from a pinned remote manifest. */
export function createRemoteRecoveryPackageCommand(): Command {
  return new Command("remote-recovery-package")
    .argument("<repository>")
    .argument("<ref>")
    .argument("<selector>")
    .action((repository: string, ref: string, selector: string) => {
      console.log(
        JSON.stringify(resolveRemoteRecoveryPackage(repository, ref, selector)),
      );
    });
}
