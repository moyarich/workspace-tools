import semver, { type ReleaseType } from "semver";

const bumps = [
  "major",
  "minor",
  "patch",
  "premajor",
  "preminor",
  "prepatch",
  "prerelease",
] as const;

function parseVersion(value: string) {
  const version = /^\d+\.\d+\.\d+/.test(value) ? semver.parse(value) : null;
  if (!version) throw Error("Invalid semantic version: " + value);
  return version;
}

function bumpVersion(baseline: string, bump: ReleaseType): string {
  const version = parseVersion(baseline);
  const core = `${version.major}.${version.minor}.${version.patch}`;
  // Explicit draft bumps historically increment the core even for prereleases.
  // A prerelease bump on an existing prerelease advances its last identifier.
  if (bump === "prerelease" && version.prerelease.length) {
    const parts = [...version.prerelease];
    const last = parts.at(-1);
    if (typeof last === "number") parts[parts.length - 1] = last + 1;
    else parts.push(0);
    return core + "-" + parts.join(".");
  }
  return semver.inc(core, bump) ?? "";
}

/**
 * Inputs used to determine the version of a persistent or newly prepared draft release.
 */
export interface DraftVersionOptions {
  /** Existing persistent draft version; highest priority. */
  persistent?: string;
  /** Version supplied by the release plan. */
  planned?: string;
  /** Explicit version supplied by the caller. */
  explicit?: string;
  /** Version selection mode: auto, bump, exact, or package-json. */
  mode?: string;
  /** Semantic-version bump; defaults to patch. */
  bump?: string;
  /** Required exact version when mode is exact. */
  exact?: string;
  /** Previous release tag, including the package prefix. */
  previousTag?: string;
  /** Expected prefix to strip from the previous tag. */
  prefix?: string;
  /** Initial release version when no previous release exists. */
  initial: string;
  /** Read the manifest version; prepared is true when checking an advanced prepared version. */
  readManifest: (prepared?: boolean) => string;
}

/**
 * Resolve a draft version without modifying manifests or publishing a release.
 * @param options - Persistent and planned versions, selection mode, prior tag, and manifest reader.
 * @returns Resolved semantic version, or an empty string when an automatic draft has no newer prepared version.
 * @throws Error for invalid versions, unsupported modes or bumps, or a missing exact target.
 * @remarks Persistent and planned versions take precedence over explicit version selection.
 */
export function resolveDraftReleaseVersion(
  options: DraftVersionOptions,
): string {
  const {
    persistent,
    planned,
    explicit = "",
    mode,
    bump = "patch",
    exact,
    previousTag = "",
    prefix = "",
    initial,
    readManifest,
  } = options;
  let version = explicit;
  if (persistent || planned) {
    version = persistent || planned!;
  } else if (mode === "exact") {
    if (!exact) throw Error("exact-version is required for exact mode");
    version = exact;
  } else if (mode === "package-json") {
    version = readManifest();
  } else if ((!mode || mode === "auto") && !explicit && previousTag) {
    const current = readManifest(true);
    version =
      current &&
      previousTag.startsWith(prefix) &&
      semver.gt(
        parseVersion(current),
        parseVersion(previousTag.slice(prefix.length)),
      )
        ? current
        : "";
  } else if (mode === "auto" || mode === "bump" || (!mode && !explicit)) {
    const kind = bump || "patch";
    if (!bumps.includes(kind as (typeof bumps)[number]))
      throw Error("Invalid version bump: " + kind);
    const previous = previousTag.startsWith(prefix)
      ? previousTag.slice(prefix.length)
      : "";
    const current = readManifest();
    if (current) parseVersion(current);
    version =
      !previous && mode !== "bump"
        ? explicit || initial
        : bumpVersion(
            mode === "bump" ? current || previous || initial : previous,
            kind as ReleaseType,
          );
  } else if (mode) {
    throw Error("Invalid version mode: " + mode);
  }
  if (version) parseVersion(version);
  return version;
}
