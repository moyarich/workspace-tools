import { Command } from "commander";
import { listGitHubReleases, queryGitHubReleases } from "./github-releases.js";

/** Retrieve a validated flat release inventory or explicit audit state. */
export function createGitHubReleasesCommand(): Command {
  return new Command("github-releases")
    .argument("<repository>")
    .option("--allow-unknown")
    .action((repository: string, options: { allowUnknown?: boolean }) => {
      console.log(
        JSON.stringify(
          options.allowUnknown
            ? queryGitHubReleases(repository)
            : listGitHubReleases(repository),
        ),
      );
    });
}
