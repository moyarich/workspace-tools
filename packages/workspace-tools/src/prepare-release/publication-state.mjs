import { execFileSync } from "node:child_process";
import semver from "semver";

// Query actual registry versions rather than assuming a local tag was published.
// Registry/network/authentication failures are never treated as first releases.
export function discoverPublishedVersions(root, packages, run = execFileSync) {
  const published = Object.create(null);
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
      raw = run("npm", args, {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      // A registry may conceal unauthorized packages with 404. Do not
      // infer a first release or fall back to a version bump on this error.
      throw new Error(
        "Unable to verify publication state for " +
          name +
          "; check registry access or supply verified --changesets-state",
      );
    }
    let versions;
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
