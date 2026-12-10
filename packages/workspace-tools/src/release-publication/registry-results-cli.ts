import { Command } from "commander";
import { readFileSync } from "node:fs";
import { aggregateRegistryResults } from "./registry-results.js";

/** Create the registry publication result aggregation command. */
export function createRegistryResultsCommand(): Command {
  return new Command("registry-results")
    .argument("<files...>")
    .action((files: string[]) => {
      const results = files.map((file) =>
        JSON.parse(readFileSync(file, "utf8")),
      );
      console.log(
        JSON.stringify(
          aggregateRegistryResults(
            JSON.parse(process.env.EXPECTED ?? "null"),
            results,
          ),
        ),
      );
    });
}
