import { Command } from "commander";
import { selectChangedDraftPackages } from "./release-package-selection.ts";

/** Create the release-package-selection command. */
export function createReleasePackageSelectionCommand(): Command {
  return new Command("release-package-selection").action(() => {
    const { PACKAGES_JSON, VERSION_BUMP } = process.env;
    process.stdout.write(
      JSON.stringify(
        selectChangedDraftPackages(
          process.cwd(),
          JSON.parse(PACKAGES_JSON || "[]"),
          VERSION_BUMP || "patch",
        ),
      ),
    );
  });
}
