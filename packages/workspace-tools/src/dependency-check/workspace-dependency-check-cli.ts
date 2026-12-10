import { Command } from "commander";
import { runDependencyCheck } from "./dependency-check.js";
import { packageChoices, selectOne } from "../cli/prompts/selection.ts";

/** Construct the workspace-dependency-check command without executing it. */
export function createWorkspaceDependencyCheckCommand(): Command {
  return new Command()
    .name("workspace-dependency-check")
    .description("Check outdated and mismatched workspace dependencies.")
    .option("--package <selector>", "Package name or directory")
    .option("-a, --all", "Check every workspace package")
    .option("-j, --json", "Output JSON")
    .option("-n, --no-assert", "Report failures without failing")
    .option("--no-interactive", "Never prompt")
    .action(async (options) => {
      let selector = options.package as string | undefined;
      if (
        !options.all &&
        !options.json &&
        !selector &&
        options.interactive &&
        !process.env.CI &&
        process.stdin.isTTY &&
        process.stderr.isTTY
      ) {
        selector = await selectOne(packageChoices(), "Package to check");
      }
      runDependencyCheck(selector, { ...options, fzf: false });
    });
}
