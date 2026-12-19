import type { WorkspacePackage } from "../workspace/workspace.ts";

/**
 * Derived package identity, Git tag, and display name for a release.
 */
export interface ReleaseIdentity {
  /** Package manifest name. */
  packageName: string;
  /** Normalized workspace-relative directory. */
  packageDirectory: string;
  /** Selected release version. */
  version: string;
  /** Full canonical Git tag. */
  tagName: string;
  /** Package-specific tag prefix, including the @ separator. */
  tagPrefix: string;
  /** Human-readable GitHub release title. */
  releaseName: string;
}

/**
 * Derive a canonical directory-scoped release identity. Root packages use their package name as the tag scope.
 * @param pkg - Workspace package directory and manifest identity.
 * @param version - Target version; defaults to the manifest version.
 * @param scope - Explicit tag convention; defaults to the historical CLI directory scope.
 * @returns Normalized package identity, tag name, tag prefix, and display name.
 * @throws Error when the package name, directory, or version is empty.
 */
export function releaseIdentity(
  pkg: Pick<WorkspacePackage, "directory" | "manifest">,
  version: string = pkg.manifest.version,
  scope: "directory" | "package-name" = "directory",
): ReleaseIdentity {
  const packageName = pkg.manifest.name?.trim();
  const packageDirectory = pkg.directory
    .replace(/^\.\//, "")
    .replace(/\/$/, "");
  const resolvedVersion = version?.trim();

  if (!packageName) {
    throw new Error("Package name is required for release identity.");
  }
  if (!packageDirectory) {
    throw new Error("Package directory is required for release identity.");
  }
  if (!resolvedVersion) {
    throw new Error("Version is required for release identity.");
  }

  const tagScope =
    scope === "package-name" || packageDirectory === "."
      ? packageName
      : packageDirectory;

  return {
    packageName,
    packageDirectory,
    version: resolvedVersion,
    tagName: `${tagScope}@${resolvedVersion}`,
    tagPrefix: `${tagScope}@`,
    releaseName: `${packageName} v${resolvedVersion}`,
  };
}
