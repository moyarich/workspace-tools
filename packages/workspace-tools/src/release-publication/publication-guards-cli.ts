import { Command } from "commander";
import { readFileSync, statSync } from "node:fs";
import {
  validateReleaseInputs,
  verifyReviewedDraft,
  verifyReleaseBranch,
} from "./publication-guards.ts";

/** Create the publication-guards CLI command. */
export function createPublicationGuardsCommand(): Command {
  return new Command("publication-guards")
    .argument("<operation>")
    .argument("[expected]")
    .argument("[actual]")
    .action((command: string, expected?: string, actual?: string) => {
      if (command === "inputs") {
        const file = process.env.CHANGELOG_FILE || "";
        validateReleaseInputs(
          process.env,
          statSync(file, { throwIfNoEntry: false })?.isFile() ?? false,
        );
      } else if (command === "branch")
        verifyReleaseBranch(expected ?? "", actual ?? "");
      else if (command === "draft") {
        const input = readFileSync(0, "utf8").trim();
        verifyReviewedDraft(
          input ? JSON.parse(input) : null,
          process.env.EXISTING_DRAFT_ID || "",
          process.env.EXPECTED_DRAFT_BODY || "",
        );
      } else throw Error("Unsupported publication guard command");
    });
}
