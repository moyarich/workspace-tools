import { Command } from "commander";
import { readFileSync, writeFileSync } from "node:fs";
import { renderReleaseDrafterConfig } from "./release-drafter-config.ts";

/** Create the release-drafter-config command. */
export function createReleaseDrafterConfigCommand(): Command {
  return new Command("release-drafter-config")
    .argument("<template>")
    .argument("<output>")
    .action((template: string, output: string) => {
      const environment = process.env;
      writeFileSync(
        output,
        renderReleaseDrafterConfig(readFileSync(template, "utf8"), {
          nameTemplate: environment.RELEASE_NAME_INPUT ?? "",
          tag: environment.RELEASE_TAG_INPUT ?? "",
          tagPrefix: environment.TAG_PREFIX ?? "",
          packageName: environment.PACKAGE_NAME ?? "",
          packageDirectory: environment.TARGET_PATH ?? ".",
          includePaths: JSON.parse(environment.INCLUDE_PATHS || "[]"),
          version: environment.INPUT_VERSION ?? "",
        }),
      );
    });
}
