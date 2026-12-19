import { Command } from "commander";
import type {
  PreparationManifest,
  PreparationReport,
} from "./preparation-report-types.ts";
import { packageInfo } from "../workspace/workspace.ts";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import {
  discoverPublishedVersions,
  pendingDeclaredReleases,
} from "./publication-state.ts";

/** Create the package-review-selection command. */
export function createPackageReviewSelectionCommand(): Command {
  return new Command("package-review-selection").action(() => {
    const dir = process.env.RUNNER_TEMP + "/release-preparation";
    const file = dir + "/manifest.json";
    const manifest: PreparationManifest = JSON.parse(
      readFileSync(file, "utf8"),
    );
    const reportPath = dir + "/report.json";
    let packages = manifest.packages;
    if (process.env.MODE === "package-json" && packages.length) {
      const published = discoverPublishedVersions(
        process.cwd(),
        packages.map((p) => packageInfo(process.cwd(), p.directory)),
      );
      packages = pendingDeclaredReleases(packages, published);
      writeFileSync(
        dir + "/review-publication.json",
        JSON.stringify(published),
      );
    } else if (existsSync(reportPath)) {
      const report: PreparationReport = JSON.parse(
        readFileSync(reportPath, "utf8"),
      );
      const published = Object.fromEntries(
        report.packages.map((p) => [p.name, p.publishedVersion]),
      );
      packages = pendingDeclaredReleases(packages, published);
    }
    writeFileSync(dir + "/review-selection.json", JSON.stringify(packages));
  });
}
