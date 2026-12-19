import { Argument, Command } from "commander";
import { readFileSync, existsSync } from "node:fs";
import { appendActionSummary } from "../github-actions/summary.js";
import {
  renderNpmPreparationSummary,
  renderGitHubReleaseSummary,
} from "./release-workflow-summary.js";

/** Render workflow outcome summaries through the installed package. */
export function createReleaseWorkflowSummaryCommand(): Command {
  return new Command("release-workflow-summary")
    .addArgument(
      new Argument("<kind>").choices(["npm-prepare", "github-release"]),
    )
    .action((kind: string) => {
      const env = process.env;
      const read = (path?: string) =>
        path && existsSync(path) ? readFileSync(path, "utf8") : "";
      appendActionSummary(
        kind === "npm-prepare"
          ? renderNpmPreparationSummary(env)
          : renderGitHubReleaseSummary(
              env,
              read(env.CHANGELOG_SECTION_FILE),
              read(env.RELEASE_CONTENT_FILE),
            ),
      );
    });
}
