import { Command } from "commander";
import {
  lookupGitHubTagRef,
  requireKnownGitHubTagRef,
} from "./github-tag-ref.js";

/** Query a GitHub tag; reject unknown state unless explicitly requested for audit. */
export function createGitHubTagRefCommand(): Command {
  return new Command("github-tag-ref")
    .argument("<repository>")
    .argument("<tag>")
    .option("--allow-unknown")
    .action(
      (
        repository: string,
        tag: string,
        options: { allowUnknown?: boolean },
      ) => {
        const result = lookupGitHubTagRef(repository, tag);
        console.log(
          JSON.stringify(
            options.allowUnknown ? result : requireKnownGitHubTagRef(result),
          ),
        );
      },
    );
}
