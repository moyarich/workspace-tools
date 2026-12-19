import { Command } from "commander";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createGitCommand } from "../git/command.ts";
import { selectPersistentDraft } from "./persistent-draft.ts";

/** Create the persistent-draft command. */
export function createPersistentDraftCommand(): Command {
  return new Command("persistent-draft").action(() => {
    const e = process.env;
    if (!e.GITHUB_OUTPUT || !e.RELEASES_FILE || !e.TARGET_BRANCH)
      throw Error("Expected release input and output paths");
    let manifest = "";
    try {
      manifest =
        JSON.parse(
          readFileSync(join(e.TARGET_PATH || ".", "package.json"), "utf8"),
        ).version ?? "";
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const git = createGitCommand();
    const result = selectPersistentDraft(
      JSON.parse(readFileSync(e.RELEASES_FILE, "utf8")).flat(),
      {
        prefix: e.TAG_PREFIX ?? "",
        branch: e.TARGET_BRANCH,
        manifest,
        bump: e.BUMP || "patch",
        verifyBaseline(tag, commit) {
          if (git(["rev-list", "-n", "1", "refs/tags/" + tag]) !== commit)
            throw Error("Staged baseline tag changed");
          git(["merge-base", "--is-ancestor", commit, "HEAD"]);
        },
      },
    );
    const outputs = [
      ["baseline-tag", result.baselineTag],
      ["baseline-sha", result.baselineSha],
      ["version", result.version],
    ];
    for (const [key, value] of outputs)
      if (value !== undefined)
        appendFileSync(e.GITHUB_OUTPUT, key + "=" + value + "\n");
  });
}
