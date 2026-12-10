import { Command } from "commander";
import { readFileSync } from "node:fs";
import { createGitCommand } from "../git/command.js";
import { resolveGitCommit } from "../git/reference.js";
import {
  requireActionEnvironment,
  requireActionBoolean,
} from "../github-actions/environment.js";
import { appendActionOutputs } from "../github-actions/outputs.js";
import { createReleaseRecordApi } from "./release-record-api.js";
import { ensureReleaseRecord } from "./release-record.js";

/** Create the release-record CLI command. */
export function createReleaseRecordCommand(): Command {
  return new Command("release-record").action(() => {
    const env = process.env;
    const repo = requireActionEnvironment(env, "GITHUB_REPOSITORY");
    const output = requireActionEnvironment(env, "GITHUB_OUTPUT");
    const api = createReleaseRecordApi(repo);
    const result = ensureReleaseRecord(api, {
      tag: env.RELEASE_TAG || "",
      name: env.RELEASE_NAME || "",
      notes: readFileSync(env.NOTES_FILE || "", "utf8").replace(/\n+$/, ""),
      targetRef: env.TARGET_REF || "",
      targetCommit: resolveGitCommit(createGitCommand(), "HEAD"),
      draft: requireActionBoolean(env.DRAFT, "draft"),
      expectedBranch: env.EXPECTED_BRANCH || "",
      expectedDraftId: env.EXISTING_DRAFT_ID || "",
      expectedDraftBody: env.EXPECTED_DRAFT_BODY || "",
    });
    appendActionOutputs(output, { ...result, id: String(result.id) });
    console.log(JSON.stringify(result));
  });
}
