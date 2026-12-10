import { Command } from "commander";
import { runValidateReleaseIdentityAction } from "./validate-release-identity.js";

/** Construct the validate-release-identity command. */
export function createValidateReleaseIdentityCommand(): Command {
  return new Command("validate-release-identity").action(() =>
    runValidateReleaseIdentityAction(),
  );
}
