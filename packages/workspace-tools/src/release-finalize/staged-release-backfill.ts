import type {
  StagedGitHubRelease,
  StagedReleaseApi,
  StagedReleaseQuery,
} from "./finalize-staged-releases.js";
import type {
  StagedReleaseBatchReporter,
  StagedReleaseBatchResult,
  StagedBackfillInput,
} from "./staged-release-batch.js";
import {
  backfillRelease,
  stagedReleaseErrorMessage,
} from "./finalize-staged-releases.js";
import {
  renderStagedBackfillReport,
  type StagedReleaseReportEntry,
} from "./staged-release-report.js";

/** Recover publication metadata for the selected package scope. */
export async function runStagedBackfill(
  input: StagedBackfillInput,
  releases: StagedGitHubRelease[],
  api: StagedReleaseApi,
  query: StagedReleaseQuery,
  reporter: StagedReleaseBatchReporter,
): Promise<StagedReleaseBatchResult> {
  if (typeof input.dryRun !== "boolean")
    throw Error("Invalid staged release dry-run flag");
  const { targets, packagePattern } = input;
  if (
    !Array.isArray(targets) ||
    !targets.some((target) => target.required !== false)
  )
    throw Error("Backfill requires explicit required registry targets");
  const results: StagedReleaseReportEntry[] = [];
  for (const release of releases.filter((r) => r.draft)) {
    const registryRows: [string, string][] = [];
    let status;
    try {
      status = await backfillRelease({
        release,
        releases,
        packagePattern,
        targets,
        api,
        query,
        dryRun: input.dryRun,
        report: (target, outcome) => registryRows.push([target.alias, outcome]),
        progress: (message) => reporter.log("  " + message),
      });
    } catch (error) {
      status = "blocked — " + stagedReleaseErrorMessage(error);
    }
    results.push({
      id: release.id,
      label: release.tag_name,
      status,
      registryRows,
    });
  }
  const report = renderStagedBackfillReport(results);
  reporter.log(report);
  reporter.summary(report);
  return { failed: false };
}
