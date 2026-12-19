import type { PublicationTarget } from "../release-publication/publication.js";
import type {
  StagedGitHubRelease,
  StagedReleaseApi,
  StagedReleaseQuery,
} from "./finalize-staged-releases.js";

export interface StagedFinalizationInput {
  repository: string;
  dryRun: boolean;
  releaseId?: string;
}

export interface StagedBackfillInput {
  dryRun: boolean;
  targets: PublicationTarget[];
  packagePattern: RegExp;
}

export interface StagedReleaseBatchInput extends StagedFinalizationInput {
  backfill?: Omit<StagedBackfillInput, "dryRun">;
}

export interface StagedReleaseBatchReporter {
  log: (message: string) => void;
  error: (message: string) => void;
  summary: (message: string) => void;
}

export interface StagedReleaseBatchResult {
  failed: boolean;
}

import { runStagedBackfill } from "./staged-release-backfill.js";
import { runStagedFinalization } from "./staged-release-finalization.js";

/** Select the batch operation after reading a single release inventory. */
export async function runStagedReleaseBatch(
  input: StagedReleaseBatchInput,
  api: StagedReleaseApi,
  query: StagedReleaseQuery,
  reporter: StagedReleaseBatchReporter = {
    log: () => {},
    error: () => {},
    summary: () => {},
  },
): Promise<StagedReleaseBatchResult> {
  if (typeof input.dryRun !== "boolean")
    throw Error("Invalid staged release dry-run flag");
  reporter.log(
    "Discover GitHub releases in " +
      input.repository +
      " (" +
      (input.dryRun ? "dry run" : "live") +
      ")",
  );
  const releases: StagedGitHubRelease[] = await api.listReleases();
  return input.backfill
    ? runStagedBackfill(
        { ...input.backfill, dryRun: input.dryRun },
        releases,
        api,
        query,
        reporter,
      )
    : runStagedFinalization(input, releases, api, query, reporter);
}
