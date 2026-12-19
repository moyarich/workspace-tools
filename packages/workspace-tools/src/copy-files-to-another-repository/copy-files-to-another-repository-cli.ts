import { Command } from "commander";
import { runCopyAction } from "./copy-files.js";

/** Construct the copy-files-to-another-repository command. */
export function createCopyFilesCommand(): Command {
  return new Command("copy-files-to-another-repository").action(() =>
    runCopyAction(),
  );
}
