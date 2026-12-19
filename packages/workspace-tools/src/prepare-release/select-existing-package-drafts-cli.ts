import { Command } from "commander";
import { readFileSync, appendFileSync } from "node:fs";
import { selectExistingPackageDrafts } from "./select-existing-package-drafts.js";

/** Create the prepared workspace draft selection command. */
export function createSelectExistingPackageDraftsCommand(): Command {
  return new Command("select-existing-package-drafts")
    .argument("<releases-file>")
    .action((file: string) => {
      const e = process.env;
      if (!e.GITHUB_OUTPUT || !e.GITHUB_SHA || !e.GITHUB_REF_NAME)
        throw Error("Missing GitHub release selection context");
      const { include, targetSha } = selectExistingPackageDrafts(
        JSON.parse(e.DISCOVERED ?? "{}").included,
        JSON.parse(readFileSync(file, "utf8")),
        e.SELECTOR ?? "",
        e.GITHUB_REF_NAME,
        e.GITHUB_SHA,
        process.cwd(),
        console.log,
      );
      if (!include.length) console.log("No eligible prepared drafts.");
      appendFileSync(
        e.GITHUB_OUTPUT,
        "matrix=" +
          JSON.stringify({ include }) +
          "\ncount=" +
          include.length +
          "\ntarget-sha=" +
          targetSha +
          "\n",
      );
    });
}
