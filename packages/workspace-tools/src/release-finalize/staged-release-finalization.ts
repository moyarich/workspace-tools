import type {
  StagedGitHubRelease,
  StagedReleaseApi,
  StagedReleaseQuery,
} from "./finalize-staged-releases.js";
import type {
  StagedReleaseBatchReporter,
  StagedReleaseBatchResult,
  StagedFinalizationInput,
} from "./staged-release-batch.js";
import { readPublication } from "../release-publication/publication.js";
import {
  finalizeRelease,
  stagedReleaseErrorMessage,
} from "./finalize-staged-releases.js";
import {
  renderStagedReleaseEntry,
  renderStagedFinalizationHeader,
  renderStagedFinalizationTotals,
  renderStagedSkippedRelease,
} from "./staged-release-report.js";

/** Verify and finalize drafts in the requested release scope. */
export async function runStagedFinalization(
  input: StagedFinalizationInput,
  releases: StagedGitHubRelease[],
  api: StagedReleaseApi,
  query: StagedReleaseQuery,
  reporter: StagedReleaseBatchReporter,
): Promise<StagedReleaseBatchResult> {
  if (typeof input.dryRun !== "boolean")
    throw Error("Invalid staged release dry-run flag");
  let failed = false;
  let eligible = 0;
  let skipped = 0;
  const drafts = releases.filter(
    (r) => r.draft && (!input.releaseId || String(r.id) === input.releaseId),
  );
  const summary = (line: string) => {
    reporter.log(line);
    reporter.summary(line + "\n");
  };
  for (const line of renderStagedFinalizationHeader({
    dryRun: input.dryRun,
    total: releases.length,
    published: releases.filter((r) => !r.draft).length,
    drafts: drafts.length,
  }))
    summary(line);
  const counts = new Map<string, number>();
  for (const release of drafts) {
    const display = String(
      release.name || release.tag_name || "Unnamed release",
    ).replace(/[\r\n]/g, " ");
    const rows = new Map<string, string>();
    let label = display;
    reporter.log(
      "Inspect release #" +
        release.id +
        ": " +
        display +
        " (" +
        release.assets.length +
        " assets)",
    );
    try {
      const info = readPublication(release.body);
      if (!info) {
        skipped++;
        const duplicate = releases.some(
          (r) => !r.draft && r.tag_name === release.tag_name,
        );
        summary(
          renderStagedSkippedRelease({
            id: release.id,
            label: display,
            duplicate,
            assetCount: release.assets.length,
          }),
        );
        continue;
      }
      eligible++;
      label = info.package + "@" + info.version;
      reporter.log(
        "Staged release: " +
          label +
          " (#" +
          release.id +
          "); canonical tag " +
          info.tag +
          "; required registries " +
          info.targets
            .filter((t) => t.required !== false)
            .map((t) => t.alias)
            .join(", "),
      );
      const status = await finalizeRelease(
        release,
        api,
        query,
        input.dryRun,
        (target, status) => {
          rows.set(target.alias, status);
          reporter.log("  [" + target.alias + "] " + status);
        },
        (message) => reporter.log("  " + message),
      );
      counts.set(status, (counts.get(status) ?? 0) + 1);
      summary(
        renderStagedReleaseEntry({
          id: release.id,
          label,
          url: release.html_url,
          status,
          registryRows: [...rows],
        }),
      );
    } catch (error) {
      failed = true;
      counts.set("blocked", (counts.get("blocked") ?? 0) + 1);
      reporter.error(
        "Release " + release.id + ": " + stagedReleaseErrorMessage(error),
      );
      summary(
        renderStagedReleaseEntry({
          id: release.id,
          label,
          status: "blocked — " + stagedReleaseErrorMessage(error),
          registryRows: [...rows],
        }),
      );
    }
  }
  for (const line of renderStagedFinalizationTotals({
    inspected: drafts.length,
    eligible,
    skipped,
    counts,
    failed,
  }))
    summary(line);
  if (input.releaseId && !drafts.length) {
    const selected = releases.find((r) => String(r.id) === input.releaseId);
    if (!selected) {
      summary("Requested release ID not found.");
      failed = true;
    } else summary("Requested release is already published.");
  }
  return { failed };
}
