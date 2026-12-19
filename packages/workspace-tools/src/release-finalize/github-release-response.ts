import { isGitHubResourceId } from "../github-api/resource-id.js";
import type { GitHubRelease } from "../release-publication/release-record.js";
import type { ReleaseCandidate } from "./find-canonical-release.js";
import type { StagedGitHubRelease } from "./finalize-staged-releases.js";
import type { ReleaseAsset } from "../release-publication/release-artifact.js";

/** Validate the common release identity contract without discarding API metadata. */
export function validateGitHubReleaseRecord(value: unknown): ReleaseCandidate {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("Invalid GitHub release record");
  const record = value as ReleaseCandidate;
  if (
    !isGitHubResourceId(record.id) ||
    typeof record.tag_name !== "string" ||
    !record.tag_name ||
    /[\r\n\0]/.test(record.tag_name) ||
    typeof record.draft !== "boolean" ||
    (record.immutable !== undefined && typeof record.immutable !== "boolean") ||
    (record.body != null && typeof record.body !== "string")
  )
    throw Error("Invalid GitHub release record");

  return record;
}

/** Validate a release asset independently of download or publication policy. */
export function validateGitHubReleaseAsset(value: unknown): ReleaseAsset {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("Invalid GitHub release asset");
  const asset = value as ReleaseAsset;
  if (
    !isGitHubResourceId(asset.id) ||
    typeof asset.name !== "string" ||
    !asset.name ||
    /[\r\n\0]/.test(asset.name) ||
    typeof asset.state !== "string" ||
    !asset.state ||
    (asset.size !== undefined &&
      (!Number.isSafeInteger(asset.size) || asset.size < 0)) ||
    (asset.digest != null && typeof asset.digest !== "string")
  )
    throw Error("Invalid GitHub release asset");
  return asset;
}

/** Require the full staged release contract for archive verification and mutation. */
export function validateStagedReleaseRecord(
  value: unknown,
  expectedId?: number,
): StagedGitHubRelease {
  const record = validateGitHubReleaseRecord(value) as StagedGitHubRelease;
  if (
    (expectedId !== undefined && record.id !== expectedId) ||
    typeof record.html_url !== "string" ||
    !Array.isArray(record.assets) ||
    (record.name != null && typeof record.name !== "string")
  )
    throw Error("Invalid staged release response");
  const ids = new Set<number>();
  for (const value of record.assets) {
    const asset = validateGitHubReleaseAsset(value);
    if (ids.has(asset.id)) throw Error("Duplicate GitHub release asset ID");
    ids.add(asset.id);
  }
  return record;
}

/** Require the identity and URL used by release-record reconciliation. */
export function validateReleaseRecordResponse(
  value: unknown,
  expectedId?: number,
): GitHubRelease {
  const record = validateGitHubReleaseRecord(value) as GitHubRelease;
  if (
    (expectedId !== undefined && record.id !== expectedId) ||
    typeof record.html_url !== "string" ||
    !record.html_url ||
    /[\r\n\0]/.test(record.html_url)
  )
    throw Error("Invalid release record response");
  return record;
}
