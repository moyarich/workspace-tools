import {
  releaseVersionModes,
  releaseVersionBumps,
  type ReleaseVersionMode,
  type ReleaseVersionBump,
} from "../release-identity/release-versions.js";

export interface PreparationChangelogConfiguration {
  requested: boolean;
  fromGit: boolean;
  output: "file" | "stdout" | "json";
  reviewedNotes: boolean;
}

export interface PreparationReportingConfiguration {
  targetBranch?: string;
  selector?: string;
  versionMode?: ReleaseVersionMode;
  versionBump?: ReleaseVersionBump;
  changelog: PreparationChangelogConfiguration;
  verifiedPublicationState: boolean;
  dryRun: boolean;
}

/** Translate runner environment at the CLI boundary. */
export function resolvePreparationReportingConfiguration(
  env: Readonly<Record<string, string | undefined>>,
  targetBranch = env.TARGET_BRANCH,
): PreparationReportingConfiguration {
  const state: unknown = env.CHANGESETS_STATE
    ? JSON.parse(env.CHANGESETS_STATE)
    : {};
  if (!state || typeof state !== "object" || Array.isArray(state))
    throw new Error("Invalid release preparation state");
  const output = env.CHANGELOG_OUTPUT ?? "file";
  if (output !== "file" && output !== "stdout" && output !== "json")
    throw new Error("Invalid changelog output: " + output);
  const versionMode = releaseVersionModes.find((mode) => mode === env.MODE);
  const versionBump = releaseVersionBumps.find((bump) => bump === env.BUMP);
  if (env.MODE && !versionMode)
    throw new Error("Invalid release version mode: " + env.MODE);
  if (env.BUMP && !versionBump)
    throw new Error("Invalid release version bump: " + env.BUMP);
  return {
    targetBranch,
    selector: env.SELECTOR,
    versionMode,
    versionBump,
    changelog: {
      requested: env.CHANGELOG === "true",
      fromGit: env.CHANGELOG_FROM_GIT === "true",
      output,
      reviewedNotes: Object.hasOwn(state, "changelogs"),
    },
    verifiedPublicationState: Object.hasOwn(state, "publishedVersions"),
    dryRun: env.DRY_RUN === "true",
  };
}
