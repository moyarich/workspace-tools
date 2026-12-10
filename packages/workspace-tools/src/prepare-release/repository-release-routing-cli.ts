import { Command } from "commander";
import { readFileSync } from "node:fs";
import {
  requireCommitSha,
  selectRepositoryPreparation,
  verifyRepositoryRevision,
} from "./repository-release-routing.js";

/** Create the repository release routing command. */
export function createRepositoryReleaseRoutingCommand(): Command {
  const program = new Command("repository-release-routing");
  program
    .command("sha")
    .argument("<sha>")
    .action((sha: string) => {
      console.log(requireCommitSha(sha));
    });
  program
    .command("route")
    .argument("<pulls-file>")
    .argument("<repository>")
    .argument("<sha>")
    .action((file: string, repo: string, sha: string) => {
      const pages = JSON.parse(readFileSync(file, "utf8"));
      if (!Array.isArray(pages) || !pages.every(Array.isArray))
        throw Error("Expected paginated pull request list");
      const match = selectRepositoryPreparation(pages.flat(), repo, sha);
      if (match) console.log(match.number);
    });
  program
    .command("verify")
    .argument("<expected>")
    .argument("<actual>")
    .argument("<ref>")
    .argument("<live>")
    .action((expected: string, actual: string, ref: string, live: string) => {
      console.log(verifyRepositoryRevision(expected, actual, ref, live));
    });
  return program;
}
