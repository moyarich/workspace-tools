import {
  releaseVersionModes,
  releaseVersionBumps,
  defaultReleaseVersionBump,
  defaultInitialReleaseVersion,
} from "../release-identity/release-versions.js";
import { Command, Option } from "commander";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { formatWorkspacePrepareReleaseResult } from "./workspace-prepare-release-output.js";
import {
  runWorkspacePrepareRelease,
  type WorkspacePrepareReleaseOptions,
} from "./workspace-prepare-release-operation.js";

/** Construct the release preparation command without running it. */
export function createWorkspacePrepareReleaseCommand(): Command {
  return new Command("workspace-prepare-release")
    .requiredOption(
      "--package <selector>",
      "Publishable workspace name/directory or all",
    )
    .addOption(
      new Option("--version-mode <mode>")
        .choices([...releaseVersionModes])
        .default("auto"),
    )
    .addOption(
      new Option("--version-bump <bump>")
        .choices([...releaseVersionBumps])
        .default(defaultReleaseVersionBump),
    )
    .option(
      "--initial-version <version>",
      "Initial release version",
      defaultInitialReleaseVersion,
    )
    .option("--exact-version <version>", "Exact release version", "")
    .option("--draft-scope", "Preview only the selected dependency component")
    .option(
      "--write",
      "Write manifests and package-lock.json; otherwise preview",
    )
    .option("--manifest <path>", "Write release manifest JSON")
    .option(
      "--report <path>",
      "Write separate stable Changesets preparation diagnostics JSON",
    )
    .option("--changelog", "Finalize changelogs for all planned releases")
    .option(
      "--changelog-from-git",
      "Include package-scoped Git commit notes (implies --changelog)",
    )
    .addOption(
      new Option(
        "--changelog-output <mode>",
        "Changelog destination (file, Markdown stdout, or JSON)",
      )
        .choices(["file", "stdout", "json"])
        .default("file"),
    )
    .option(
      "--changesets-state <path>",
      "Optional verified publication state and approvedTargets/excludedPending/changelogs",
    )
    .action(async (values: WorkspacePrepareReleaseOptions) => {
      const result = await runWorkspacePrepareRelease(values);
      for (const warning of result.warnings) console.error(warning);
      if (values.manifest)
        writeFileSync(
          resolve(values.manifest),
          JSON.stringify(result.manifest, null, 2) + "\n",
        );
      if (values.report)
        writeFileSync(
          resolve(values.report),
          JSON.stringify(result.report, null, 2) + "\n",
        );
      process.stdout.write(
        formatWorkspacePrepareReleaseResult(result, values.changelogOutput),
      );
    });
}
