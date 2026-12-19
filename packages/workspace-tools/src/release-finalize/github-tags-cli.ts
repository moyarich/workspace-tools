import { Command } from "commander";
import { listGitHubTags } from "./github-tags.js";

/** Expose a verified flat tag inventory. */
export function createGitHubTagsCommand(): Command {
  return new Command("github-tags")
    .argument("<repository>")
    .action((repository: string) => {
      console.log(JSON.stringify(listGitHubTags(repository)));
    });
}
