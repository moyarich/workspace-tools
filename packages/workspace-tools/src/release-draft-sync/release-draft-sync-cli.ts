import { Command } from "commander";
import { runReleaseDraftSyncAction } from "./release-draft-sync.js";

/** Construct the release-draft-sync command. */
export function createReleaseDraftSyncCommand(): Command {
  return new Command("release-draft-sync").action(() =>
    runReleaseDraftSyncAction(),
  );
}
