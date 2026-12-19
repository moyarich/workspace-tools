import { Command } from "commander";
import { resolveWorkspaces } from "./resolve-workspaces.js";

/** Construct the workspace resolution command without executing it. */
export function createResolveWorkspacesCommand(): Command {
  return new Command("resolve-workspaces")
    .option("--cwd <path>")
    .option("--package <selector>", "Workspace selector", "all")
    .option("--range <range>", "Dependency range", "caret")
    .option("--output <file>", "Report file", "resolve-workspaces.json")
    .option("--write", "Update manifests")
    .action(async (options) => {
      const report = await resolveWorkspaces({
        cwd: options.cwd,
        packageSelector: options.package,
        range: options.range,
        output: options.output,
        write: options.write,
      });
      console.log(JSON.stringify(report, null, 2));
    });
}
