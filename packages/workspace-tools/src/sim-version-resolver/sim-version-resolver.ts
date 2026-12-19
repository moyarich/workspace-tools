import semver from "semver";

/** Shared, side-effect-free SemVer resolver for release workflows and CLI. */
const BUMPS = new Set([
  "major",
  "minor",
  "patch",
  "premajor",
  "preminor",
  "prepatch",
  "prerelease",
] as const);

type Bump = typeof BUMPS extends Set<infer T> ? T : never;

/**
 * Resolve an explicit semantic version or a supported semantic-version bump without modifying files.
 * @param currentVersion - Current valid semantic version.
 * @param versionSpec - Exact semantic version or supported bump keyword.
 * @returns Exact version or computed next version.
 * @throws Error for an invalid current version, unsupported bump, or failed increment.
 * @example
 * resolveNextVersion("1.2.3", "minor"); // "1.3.0"
 */
export function resolveNextVersion(
  currentVersion: string,
  versionSpec: string,
): string {
  if (!semver.valid(currentVersion)) {
    throw new Error(`Invalid current SemVer: ${currentVersion}`);
  }

  if (semver.valid(versionSpec)) {
    return versionSpec;
  }

  if (!BUMPS.has(versionSpec as Bump)) {
    throw new Error(`Invalid release bump: ${versionSpec}`);
  }

  const next = semver.inc(currentVersion, versionSpec as Bump);
  if (!next) {
    throw new Error(`Unable to resolve release bump: ${versionSpec}`);
  }
  return next;
}

/**
 * Resolve a release version according to the selected version mode.
 * @param currentVersion - Current package manifest version.
 * @param mode - Bump, exact, or package-json selection mode.
 * @param bump - SemVer bump for bump mode; defaults to patch.
 * @param exactVersion - Explicit target for exact mode.
 * @returns Selected semantic version.
 * @throws Error when the selected mode or its required version is invalid.
 */
export function resolveVersionSelection(
  currentVersion: string,
  mode: "bump" | "exact" | "package-json",
  bump = "patch",
  exactVersion = "",
): string {
  if (mode === "package-json") {
    if (!semver.valid(currentVersion)) {
      throw new Error(`Invalid package.json SemVer: ${currentVersion}`);
    }
    return currentVersion;
  }
  if (mode === "exact") {
    if (!semver.valid(exactVersion)) {
      throw new Error(`Invalid exact SemVer: ${exactVersion}`);
    }
    return exactVersion;
  }
  if (mode === "bump") return resolveNextVersion(currentVersion, bump);
  throw new Error(`Invalid release mode: ${mode}`);
}
