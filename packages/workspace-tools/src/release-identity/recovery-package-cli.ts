import { Command } from "commander";
import { resolveRecoveryPackage } from "./recovery-package.js";

/** Resolve package metadata for reset or restore. */
export function createRecoveryPackageCommand(): Command {
  return new Command("recovery-package")
    .argument("<selector>")
    .option("--commit <sha>", "Read the manifest at a historical commit")
    .action((selector: string, options: { commit?: string }) => {
      console.log(
        JSON.stringify(
          resolveRecoveryPackage(process.cwd(), selector, options.commit),
        ),
      );
    });
}
