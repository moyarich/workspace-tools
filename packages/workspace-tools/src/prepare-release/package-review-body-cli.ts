import { resolvePreparationReportingConfiguration } from "./preparation-reporting-configuration.js";
import { renderPackageReviewBody } from "./package-review-body.js";
import type { PublishedVersions } from "./publication-state.js";
import { Command } from "commander";
import type {
  PreparedPackage,
  PreparationReport,
} from "./preparation-report-types.ts";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

/** Create the package-review-body command. */
export function createPackageReviewBodyCommand(): Command {
  return new Command("package-review-body").action(() => {
    const env = process.env;
    const dir = env.RUNNER_TEMP + "/release-preparation";
    const packages: PreparedPackage[] = JSON.parse(
      readFileSync(dir + "/review-selection.json", "utf8"),
    );
    const report: PreparationReport | null = existsSync(dir + "/report.json")
      ? JSON.parse(readFileSync(dir + "/report.json", "utf8"))
      : null;
    const published: PublishedVersions = existsSync(
      dir + "/review-publication.json",
    )
      ? JSON.parse(readFileSync(dir + "/review-publication.json", "utf8"))
      : {};
    const config = resolvePreparationReportingConfiguration(env, env.BASE);
    writeFileSync(
      dir + "/pr-body.md",
      renderPackageReviewBody({
        packages,
        report,
        published,
        config,
        runUrl: `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`,
      }),
    );
  });
}
