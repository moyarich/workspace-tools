import { resolvePreparationReportingConfiguration } from "./preparation-reporting-configuration.js";
import { renderPreparationSummary } from "./preparation-summary.js";
import { Command } from "commander";
import type {
  PreparationManifest,
  PreparationReport,
} from "./preparation-report-types.ts";
import { createGitCommand } from "../git/command.js";
import {
  readFileSync,
  appendFileSync,
  existsSync,
  writeFileSync,
} from "node:fs";

/** Create the preparation-summary command. */
export function createPreparationSummaryCommand(): Command {
  return new Command("preparation-summary").action(() => {
    const dir = process.env.RUNNER_TEMP + "/release-preparation";
    const read = (file: string) =>
      JSON.parse(readFileSync(dir + "/" + file, "utf8"));
    const manifest: PreparationManifest = read("manifest.json");
    const report: PreparationReport | null = existsSync(dir + "/report.json")
      ? read("report.json")
      : null;
    const env = process.env;
    const config = resolvePreparationReportingConfiguration(env);
    const command = createGitCommand(undefined, false);
    const git = (...args: string[]) => command(args);
    const tracked = git("diff", "--name-only", "-z", "HEAD", "--")
      .split("\0")
      .filter(Boolean);
    const untracked = git("ls-files", "--others", "--exclude-standard", "-z")
      .split("\0")
      .filter(Boolean);
    const files = [...new Set([...tracked, ...untracked])]
      .filter(
        (file) =>
          file !== ".release-tools" && !file.startsWith(".release-tools/"),
      )
      .sort();
    if (existsSync(dir + "/release-notes.json")) {
      const {
        changelogs,
      }: { changelogs: { name: string; markdown: string }[] } =
        read("release-notes.json");
      if (!Array.isArray(changelogs))
        throw new Error("Missing structured changelog output");
      writeFileSync(
        dir + "/release-notes.md",
        changelogs
          .map(
            ({ name, markdown }) => "# " + name + "\n\n" + markdown.trimEnd(),
          )
          .join("\n\n") + "\n",
      );
    }
    const notes = existsSync(dir + "/release-notes.md")
      ? readFileSync(dir + "/release-notes.md", "utf8")
      : undefined;
    if (!env.GITHUB_STEP_SUMMARY) throw Error("Missing GITHUB_STEP_SUMMARY");
    appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      renderPreparationSummary({ manifest, report, config, files, notes }),
    );
  });
}
