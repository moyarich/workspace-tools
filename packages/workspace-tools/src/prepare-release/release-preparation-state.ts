import { readFileSync } from "node:fs";
import { validateSchema } from "../validate-schema/validate-schema.js";
import schema from "../schemas/release-preparation-state.schema.json" with { type: "json" };
import semver from "semver";
import type { PublishedVersions } from "./publication-state.js";
import type { ChangelogLinks } from "./keep-a-changelog.js";

export interface ReviewedReleaseChangelog {
  notes?: string;
  links?: ChangelogLinks;
}
export interface ReleasePreparationState {
  publishedVersions?: PublishedVersions;
  approvedTargets?: Record<string, string>;
  excludedPending?: string[];
  changelogs?: Record<string, ReviewedReleaseChangelog>;
}

/** Validate external preparation state before any registry lookup or file update. */
export function parseReleasePreparationState(
  value: unknown,
): ReleasePreparationState {
  const validation = validateSchema(schema, value, "release preparation state");
  if (validation.valid === false) throw new Error(validation.error);
  const state = value as ReleasePreparationState;
  for (const [name, version] of Object.entries(state.publishedVersions ?? {})) {
    if (
      version !== null &&
      (!semver.valid(version) || semver.prerelease(version))
    )
      throw new Error("Invalid published version for " + name);
  }
  for (const [name, version] of Object.entries(state.approvedTargets ?? {})) {
    if (!semver.valid(version) || semver.prerelease(version))
      throw new Error("Invalid approved target for " + name);
  }
  return state;
}

/** Load a validated preparation state file. */
export function loadReleasePreparationState(
  file: string,
): ReleasePreparationState {
  return parseReleasePreparationState(JSON.parse(readFileSync(file, "utf8")));
}
