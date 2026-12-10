import { Command } from "commander";
import { readFileSync, writeFileSync, appendFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { resolvePublicationContent } from "./publication-content.ts";

/** Create the publication-content CLI command. */
export function createPublicationContentCommand(): Command {
  return new Command("publication-content").action(() => {
    const env = process.env;
    const changelog = env.CHANGELOG_FILE || "";
    const draft = env.EXISTING_DRAFT_ID
      ? JSON.parse(readFileSync(0, "utf8"))
      : undefined;
    if (
      draft &&
      (String(draft.id) !== env.EXISTING_DRAFT_ID ||
        (draft.body != null && typeof draft.body !== "string"))
    )
      throw Error("Unexpected selected release response");
    if (env.EXISTING_DRAFT_ID && !draft)
      throw Error("Selected release response missing");
    const result = resolvePublicationContent({
      changelog: statSync(changelog, { throwIfNoEntry: false })?.isFile()
        ? readFileSync(changelog, "utf8")
        : "",
      version: env.VERSION || "",
      override: env.RELEASE_NOTES || "",
      existingDraftBody: draft ? (draft.body ?? "") : undefined,
    });
    const directory = env.RUNNER_TEMP;
    if (!directory || !env.GITHUB_OUTPUT)
      throw Error("Missing workflow output directory");
    const section = join(directory, "changelog-section.md");
    const content = join(directory, "release-content.md");
    writeFileSync(section, result.section + "\n");
    writeFileSync(
      content,
      result.content + (result.content.endsWith("\n") ? "" : "\n"),
    );
    appendFileSync(
      env.GITHUB_OUTPUT,
      "file=" +
        content +
        "\nrelease-content-file=" +
        content +
        "\nchangelog-section-file=" +
        section +
        "\nsource=" +
        result.source +
        "\n",
    );
  });
}
