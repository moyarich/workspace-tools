import { Command } from "commander";
import { appendActionSummary } from "../github-actions/summary.js";
import { requireActionBoolean } from "../github-actions/environment.js";
import {
  createReleaseTagMoveApi,
  executeReleaseTagMove,
} from "./release-tag-move.js";
import { renderReleaseTagMoveReport } from "./release-tag-move-report.js";

/** Move a tag using the native package command. */
export function createReleaseTagMoveCommand(): Command {
  return new Command("release-tag-move")
    .argument("<repository>")
    .argument("<tag>")
    .argument("<commit>")
    .option("--dry-run <value>", "Preview only", "true")
    .option(
      "--require-branch-head <value>",
      "Require the checked-out branch head",
      "false",
    )
    .action(
      (
        repository: string,
        tag: string,
        commit: string,
        options: { dryRun: string; requireBranchHead: string },
      ) => {
        const result = executeReleaseTagMove(
          createReleaseTagMoveApi(repository),
          {
            tag,
            commit,
            dryRun: requireActionBoolean(options.dryRun, "dry-run"),
            requireBranchHead: requireActionBoolean(
              options.requireBranchHead,
              "require-branch-head",
            ),
          },
        );
        appendActionSummary(renderReleaseTagMoveReport(tag, result));
        console.log(
          result.dryRun
            ? "Preview only. No tag changes were made."
            : "Release tag movement verified.",
        );
      },
    );
}
