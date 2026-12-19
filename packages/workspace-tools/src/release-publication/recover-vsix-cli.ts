import { Argument, Command } from "commander";
import { recoverVsix } from "./recover-vsix.js";

/** Create the registry VSIX recovery command. */
export function createRecoverVsixCommand(): Command {
  return new Command("recover-vsix")
    .description("Recover an existing VSIX archive from its registry")
    .addArgument(new Argument("<source>").choices(["openvsx", "marketplace"]))
    .argument("<name>")
    .argument("<version>")
    .argument("<variant>")
    .argument("<output>")
    .action(
      async (
        source: string,
        name: string,
        version: string,
        variant: string,
        output: string,
      ) => {
        await recoverVsix(source, name, version, variant, output);
      },
    );
}
