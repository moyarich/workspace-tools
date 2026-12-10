import { verifyGitHubPackageAbsence } from "../release-publication/github-package-absence.ts";
import {
  executeRegistryCommand,
  npmRegistryErrorCode,
  type RegistryCommand,
} from "../release-publication/registry-transport.ts";
import semver from "semver";
import type { WorkspacePackage } from "../workspace/workspace.ts";

/** Verified stable registry versions; null represents a verified first release. */
export type PublishedVersions = Record<string, string | null>;
/** Package name and declared version used for reconciliation. */
export interface DeclaredRelease {
  name: string;
  version: string;
}
// Query actual registry versions rather than assuming a local tag was published.
// Registry/network/authentication failures are never treated as first releases.
/** An unsuccessful registry query; it never establishes publication state. */
export class PublicationLookupError extends Error {
  readonly packageName: string;
  readonly notFound: boolean;

  constructor(packageName: string, notFound: boolean, cause: unknown) {
    super(
      "Unable to verify publication state for " +
        packageName +
        (notFound
          ? "; registry returned E404. Verify registry access and package absence; for a confirmed unpublished package, supply --changesets-state with publishedVersions[" +
            packageName +
            "] set to null"
          : "; check registry access or supply verified --changesets-state"),
      { cause },
    );
    this.packageName = packageName;
    this.notFound = notFound;
  }
}

/** Query stable versions; require independent evidence before treating a miss as unpublished. */
export function discoverPublishedVersions(
  root: string,
  packages: WorkspacePackage[],
  run?: RegistryCommand,
): PublishedVersions {
  const runRegistry: RegistryCommand = run ?? executeRegistryCommand;
  const published: PublishedVersions = Object.create(null);
  for (const pkg of packages) {
    const name = pkg.manifest.name;
    const args = [
      "view",
      name,
      "versions",
      "--json",
      "--prefer-online",
      "--fetch-retries=0",
      "--fetch-timeout=30000",
    ];
    if (pkg.manifest.publishConfig?.registry)
      args.push("--registry", pkg.manifest.publishConfig.registry);
    let raw;
    try {
      raw = runRegistry("npm", args, {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      // A registry may conceal unauthorized packages with 404. Do not
      // infer a first release or fall back to a version bump on this error.
      const notFound = npmRegistryErrorCode(error) === "E404";
      if (
        notFound &&
        pkg.manifest.publishConfig?.registry?.replace(/\/$/, "") ===
          "https://npm.pkg.github.com" &&
        verifyGitHubPackageAbsence(
          root,
          name,
          process.env.GH_PACKAGE_OWNER_TOKEN,
          run,
        )
      ) {
        published[name] = null;
        continue;
      }
      throw new PublicationLookupError(name, notFound, error);
    }
    let versions: unknown;
    try {
      versions = JSON.parse(raw);
    } catch {
      throw new Error("Invalid registry response for " + name);
    }
    if (typeof versions === "string") versions = [versions];
    if (
      !Array.isArray(versions) ||
      !versions.length ||
      versions.some((v) => typeof v !== "string" || !semver.valid(v))
    )
      throw new Error("Invalid published versions for " + name);
    const latest = versions
      .filter((v) => !semver.prerelease(v))
      .sort(semver.compare)
      .at(-1);
    if (!latest)
      throw new Error(
        "No stable published version for " +
          name +
          "; use native release preparation",
      );
    published[name] = latest;
  }
  return published;
}

/** Select declared stable versions that are ahead of verified publication. */
export function pendingDeclaredReleases<T extends DeclaredRelease>(
  packages: T[],
  published: PublishedVersions,
): T[] {
  return packages.filter(({ name, version }) => {
    if (!Object.hasOwn(published, name))
      throw new Error("Missing verified publication state for " + name);
    const baseline = published[name];
    if (
      !semver.valid(version) ||
      semver.prerelease(version) ||
      (baseline !== null &&
        (!semver.valid(baseline) || semver.prerelease(baseline)))
    )
      throw new Error("Unsupported stable publication state for " + name);
    return baseline === null || semver.gt(version, baseline);
  });
}
