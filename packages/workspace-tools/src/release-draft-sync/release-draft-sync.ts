import { formatReleaseCommits } from "./commit-rules.js";
import {
  draftChangelogSection,
  hasMeaningfulGeneratedBody,
} from "./release-note-rules.js";
import { reconcileReleaseBody } from "./release-body-rules.js";
/** Commander-powered CLI command and feature implementation. @module */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import process from "node:process";
import { createGitCommand } from "../git/command.js";
import { readActionInput } from "../github-actions/environment.js";
import { appendActionOutputs } from "../github-actions/outputs.js";
function commitFallback(targetPath: string): string {
  const args = ["log", "--reverse", "--format=%s%x09%h", "HEAD"];
  if (targetPath && targetPath !== ".") {
    args.push("--", targetPath);
  }
  const output = createGitCommand()(args);
  return formatReleaseCommits(output);
}
function runReleaseDraftSyncAction(): void {
  const existingBodyFile = readActionInput("existing-body-file", true);
  const generatedBodyFile = readActionInput("generated-body-file", true);
  const outputFile = readActionInput("output-file", true);
  const changelogPath = readActionInput("changelog-path") || "CHANGELOG.md";
  const version = readActionInput("version");
  const targetKey = readActionInput("target-key") || "root";
  const seedSha = readActionInput("seed-sha");
  const targetPath = readActionInput("target-path");
  const existingBody = existsSync(existingBodyFile)
    ? readFileSync(existingBodyFile, "utf8")
    : "";
  const generatedBody = existsSync(generatedBodyFile)
    ? readFileSync(generatedBodyFile, "utf8")
    : "";
  const curatedNotes =
    version && existsSync(changelogPath)
      ? draftChangelogSection(readFileSync(changelogPath, "utf8"), version)
      : "";
  const commitNotes =
    !curatedNotes &&
    !existingBody.trim() &&
    !hasMeaningfulGeneratedBody(generatedBody.trim())
      ? commitFallback(targetPath)
      : "";
  const result = reconcileReleaseBody({
    existingBody,
    generatedBody,
    curatedNotes,
    commitNotes,
    targetKey,
    seedSha,
  });
  writeFileSync(
    outputFile,
    `${result.trim()}
`,
  );
  if (process.env.GITHUB_OUTPUT)
    appendActionOutputs(process.env.GITHUB_OUTPUT, {
      "body-file": outputFile,
      "seed-sha": seedSha,
    });
}
export { runReleaseDraftSyncAction };
