import { Argument, Command } from "commander";
import { readFileSync, appendFileSync } from "node:fs";
import { createGitCommand } from "../git/command.js";
import { planRepositoryRelease } from "./repository-release-plan.ts";

/** Create the repository-release-plan command. */
export function createRepositoryReleasePlanCommand(): Command {
  return new Command("repository-release-plan")
    .addArgument(new Argument("<operation>").choices(["prepare", "verify"]))
    .argument("<releases-file>")
    .action((command: "prepare" | "verify", releasesFile: string) => {
      const env = process.env;
      const pages = JSON.parse(readFileSync(releasesFile, "utf8"));
      if (!Array.isArray(pages) || !pages.every(Array.isArray))
        throw Error("Expected paginated GitHub release list");
      const releases = pages.flat();
      if (
        releases.some(
          (r) =>
            !r ||
            typeof r.tag_name !== "string" ||
            typeof r.draft !== "boolean" ||
            typeof r.prerelease !== "boolean",
        )
      )
        throw Error("Invalid GitHub release list");
      const result = planRepositoryRelease(
        process.cwd(),
        releases,
        {
          mode: command === "verify" ? "package-json" : env.MODE || "exact",
          bump: command === "verify" ? "patch" : env.BUMP || "patch",
          exact: command === "verify" ? "" : env.VERSION || "",
          initial: command === "verify" ? "0.1.0" : env.INITIAL || "0.1.0",
        },
        command === "prepare",
      );
      const sha = createGitCommand()(["rev-parse", "HEAD"]);
      if (env.GITHUB_OUTPUT)
        appendFileSync(
          env.GITHUB_OUTPUT,
          "version=" +
            result.version +
            "\ntag=" +
            result.tag +
            "\nsha=" +
            sha +
            "\n",
        );
      if (env.GITHUB_STEP_SUMMARY)
        appendFileSync(
          env.GITHUB_STEP_SUMMARY,
          "## Repository release target\n\n- Version: " +
            result.version +
            "\n- Commit: " +
            sha +
            "\n- Publication: GitHub Release only (no npm registry)\n",
        );
      console.log(JSON.stringify(result, null, 2));
    });
}
