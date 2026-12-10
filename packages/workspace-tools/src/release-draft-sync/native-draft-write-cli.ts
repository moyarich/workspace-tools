import { Command } from "commander";
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { createGitCommand } from "../git/command.js";
import { hasDraftPackageChanges } from "./has-draft-package-changes.js";
import { prepareNativeDraftWrite } from "./prepare-native-draft-write.js";

/** Create the scoped draft change detection command. */
export function createHasDraftPackageChangesCommand(): Command {
  return new Command("has-draft-package-changes")
    .argument("<directory>")
    .argument("<tag>")
    .action((directory: string, tag: string) => {
      process.stdout.write(String(hasDraftPackageChanges(directory, tag)));
    });
}

/** Create the native draft write preparation command. */
export function createPrepareNativeDraftWriteCommand(): Command {
  return new Command("prepare-native-draft-write")
    .argument("<releases-file>")
    .action((file: string) => {
      const e = process.env;
      if (!e.GITHUB_OUTPUT || !e.BODY_FILE)
        throw Error("Missing native draft output paths");
      const result = prepareNativeDraftWrite(
        JSON.parse(readFileSync(file, "utf8")),
        {
          identity: {
            package: e.PACKAGE_NAME || e.TARGET_KEY || "",
            version: e.RELEASE_VERSION || "",
            tag: e.RELEASE_TAG || "",
            target: e.TARGET_KEY || "",
            "seed-sha": e.SEED_SHA,
          },
          name: e.RELEASE_NAME || "",
          existingId: e.EXISTING_ID ?? "",
          readExistingBody: () =>
            readFileSync(e.EXISTING_BODY_FILE ?? "", "utf8"),
          readBody: () => readFileSync(e.BODY_FILE!, "utf8"),
        },
      );
      if (!result.eligible) {
        appendFileSync(
          e.GITHUB_OUTPUT,
          "eligible=false\nreason=" + result.reason + "\n",
        );
        return;
      }
      writeFileSync(e.BODY_FILE, result.body + "\n");
      writeFileSync(
        ".github/release-drafter-write.json",
        JSON.stringify(result.config),
      );
      const head = createGitCommand()(["rev-parse", "HEAD"]);
      appendFileSync(e.GITHUB_OUTPUT, "eligible=true\nhead=" + head + "\n");
    });
}
