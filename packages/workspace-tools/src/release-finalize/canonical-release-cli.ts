import { Command } from "commander";
import { readFileSync } from "node:fs";
import { findCanonicalRelease } from "./find-canonical-release.js";

/** Create the canonical release lookup command. */
export function createFindCanonicalReleaseCommand(): Command {
  return new Command("find-canonical-release")
    .description("Find the canonical release in JSON records read from stdin")
    .argument("<tag>", "Canonical release tag")
    .action((tag: string) => {
      const release = findCanonicalRelease(
        JSON.parse(readFileSync(0, "utf8")),
        tag,
      );
      if (release) console.log(JSON.stringify(release));
    });
}
