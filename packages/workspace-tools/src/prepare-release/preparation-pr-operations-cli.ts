import { appendActionOutputs } from "../github-actions/outputs.js";
import { requireActionEnvironment } from "../github-actions/environment.js";
import { Command } from "commander";
import { readFileSync } from "node:fs";
import {
  createPreparationBranch,
  openNpmPreparationPullRequest,
  pushPreparationBranch,
  createPreparationPullRequest,
  runPreparationCommand,
} from "./preparation-pr-operations.js";

/** Create the explicit preparation pull request operations command. */
export function createPreparationPrOperationsCommand(): Command {
  const program = new Command("preparation-pr-operations");
  program
    .command("branch")
    .argument("<branch>")
    .action((branch: string) => {
      createPreparationBranch(runPreparationCommand, branch);
    });
  program
    .command("push")
    .argument("<branch>")
    .argument("<message>")
    .action((branch: string, message: string) => {
      pushPreparationBranch(runPreparationCommand, branch, message);
    });
  program
    .command("open")
    .argument("<branch>")
    .argument("<title>")
    .action((branch: string, title: string) => {
      console.log(
        createPreparationPullRequest(runPreparationCommand, {
          repository: process.env.GITHUB_REPOSITORY || "",
          base: process.env.BASE || "main",
          branch,
          title,
          body: readFileSync(
            process.env.RUNNER_TEMP + "/release-preparation/pr-body.md",
            "utf8",
          ),
        }),
      );
    });
  program.command("open-npm").action(() => {
    const env = process.env;
    const output = requireActionEnvironment(env, "GITHUB_OUTPUT");
    const url = openNpmPreparationPullRequest(runPreparationCommand, {
      repository: env.GITHUB_REPOSITORY || "",
      base: env.BASE || "",
      branch: env.PREPARE_BRANCH || "",
      packageName: env.PACKAGE_SELECTOR || "",
      version: env.PACKAGE_VERSION || "",
      runUrl:
        (env.GITHUB_SERVER_URL || "") +
        "/" +
        env.GITHUB_REPOSITORY +
        "/actions/runs/" +
        env.GITHUB_RUN_ID,
    });
    appendActionOutputs(output, { url });
  });
  return program;
}
