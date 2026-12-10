import { releaseIdentity } from "./release-identity.ts";

/** Resolve recovery tags from a manifest at the selected source revision. */
export function resolveRecoveryIdentity(input: {
  packageName: string;
  packageDirectory: string;
  version: string;
  customTagPrefix?: string;
  matchMode: string;
  exactTag?: string;
}): { tag: string; tagPrefix: string; releaseName: string } {
  const { packageName, packageDirectory, version, matchMode, exactTag } = input;
  if (!packageName || !packageDirectory || !version) {
    throw new Error("Package name, directory and version are required.");
  }
  const pkg = {
    directory: packageDirectory,
    manifest: { name: packageName, version },
  };
  const named = releaseIdentity(pkg, version, "package-name");
  const directory = releaseIdentity(pkg, version, "directory");
  let tagPrefix = input.customTagPrefix || named.tagPrefix;
  if (matchMode === "exact") {
    if (!exactTag) {
      throw new Error("exact-tag is required when match-mode is exact.");
    }
    if (directory.packageDirectory !== "." && exactTag === directory.tagName) {
      tagPrefix = directory.tagPrefix;
    }
    if (exactTag !== `${tagPrefix}${named.version}`) {
      throw new Error(
        "Exact tag must match the selected package and version (canonical or legacy).",
      );
    }
  } else if (matchMode !== "package-json") {
    throw new Error("match-mode must be package-json or exact.");
  }

  return {
    tag: `${tagPrefix}${named.version}`,
    tagPrefix,
    releaseName: named.releaseName,
  };
}
