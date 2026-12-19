import { Command, InvalidArgumentError, Option } from "commander";
import {
  DEFAULT_WORKFLOW,
  parseFileList,
  parseIncluded,
  syncReleaseChoices,
} from "./sync-release-choices.js";

function parseOption(parser: (value: string) => string[]) {
  return (value: string): string[] => {
    try {
      return parser(value);
    } catch (error) {
      throw new InvalidArgumentError(
        error instanceof Error ? error.message : String(error),
      );
    }
  };
}

/** Create the sync-release-choices Commander command. */
export function createSyncReleaseChoicesCommand(): Command {
  return new Command("sync-release-choices")
    .description("Sync workflow_dispatch package choices in workflow files")
    .addOption(
      new Option("--workflow-file <path>", "workflow file to update")
        .env("WORKFLOW_FILE")
        .default(DEFAULT_WORKFLOW),
    )
    .addOption(
      new Option("--workflow-files <json>", "JSON array of workflow files")
        .env("WORKFLOW_FILES")
        .argParser(parseOption(parseFileList))
        .default([]),
    )
    .addOption(
      new Option("--release-packages <json>", "release packages JSON")
        .env("RELEASE_PACKAGES_JSON")
        .argParser(parseOption(parseIncluded))
        .default([]),
    )
    .addOption(
      new Option("--publish-packages <json>", "publish packages JSON")
        .env("PUBLISH_PACKAGES_JSON")
        .argParser(parseOption(parseIncluded))
        .default([]),
    )
    .action(syncReleaseChoices);
}
