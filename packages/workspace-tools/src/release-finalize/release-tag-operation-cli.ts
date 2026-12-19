import { Argument, Command } from "commander";
import { requireActionEnvironment } from "../github-actions/environment.js";
import {
  runReleaseTagOperation,
  type ReleaseTagOperation,
} from "./release-tag-operation.js";

/** Create the release tag operation command. */
export function createReleaseTagOperationCommand(): Command {
  return new Command("release-tag-operation")
    .addArgument(
      new Argument("<operation>").choices(["create", "verify", "move-major"]),
    )
    .argument("<tag>")
    .action((operation: ReleaseTagOperation, tag: string) => {
      runReleaseTagOperation(
        requireActionEnvironment(process.env, "GITHUB_REPOSITORY"),
        operation,
        tag,
      );
    });
}
