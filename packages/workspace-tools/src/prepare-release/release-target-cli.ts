import { Argument, Command } from "commander";
import { resolveExtensionReleaseTarget } from "./release-targets.ts";

/** Create the release-target command. */
export function createReleaseTargetCommand(): Command {
  return new Command("release-target")
    .argument("<directory>")
    .addArgument(new Argument("<type>").choices(["browser", "vscode"]))
    .argument("[prefix]", "Tag prefix", "v")
    .argument("[tag]", "Requested tag", "")
    .action(
      (
        directory: string,
        type: "browser" | "vscode",
        prefix: string,
        tag: string,
      ) => {
        console.log(
          JSON.stringify(
            resolveExtensionReleaseTarget(
              process.cwd(),
              directory,
              type,
              prefix,
              tag,
            ),
          ),
        );
      },
    );
}
