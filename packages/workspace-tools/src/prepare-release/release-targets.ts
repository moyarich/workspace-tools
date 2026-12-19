import { readFileSync, writeFileSync } from "node:fs";
import { resolve, relative, isAbsolute, sep } from "node:path";
import semver from "semver";
import {
  artifactName,
  type ArtifactType,
} from "../release-publication/release-artifact.ts";
import { packageInfo, workspacePackages } from "../workspace/workspace.ts";

/** Release scope is independent of the distributable artifact. */
export type ReleaseTarget =
  | {
      scope: "repository";
      artifactType: "none";
      directory: ".";
      name: string;
      version: string;
      tag: string;
    }
  | {
      scope: "package";
      artifactType: ArtifactType;
      directory: string;
      name: string;
      version: string;
      tag: string;
    };

/** Explicit artifact selection for an extension package, including private packages. */
export interface ExtensionReleaseSelection {
  directory: string;
  artifactType: "vscode" | "browser";
  tagPrefix?: string;
}

/** Discover repository, npm and explicitly configured extension release targets. */
export function discoverReleaseTargets(
  root: string,
  includeRepository = false,
  extensions: ExtensionReleaseSelection[] = [],
): ReleaseTarget[] {
  const manifest = packageInfo(root, ".");
  const packages = workspacePackages(root);
  const candidates = [manifest, ...packages];
  const selected = new Map<string, ExtensionReleaseSelection>();
  for (const extension of extensions) {
    if (!["vscode", "browser"].includes(extension.artifactType))
      throw Error("Unsupported extension artifact type");
    const pkg = packageInfo(root, extension.directory);
    if (pkg.directory !== extension.directory || selected.has(pkg.directory))
      throw Error("Expected unique canonical extension directory");
    selected.set(pkg.directory, extension);
  }
  const targets: ReleaseTarget[] = [];
  for (const pkg of candidates) {
    const { name, version, private: isPrivate } = pkg.manifest;
    const extension = selected.get(pkg.directory);
    if (!extension && isPrivate === true) continue;
    const artifactType = extension?.artifactType ?? "npm";
    const artifactIdentity = extension
      ? resolveExtensionReleaseTarget(
          root,
          pkg.directory,
          extension.artifactType,
          extension.tagPrefix,
        ).name
      : name;
    const prefix =
      extension?.tagPrefix ??
      (extension && pkg.directory === "." ? "v" : name + "@");
    if (!prefix || /\s/.test(prefix)) throw Error("Invalid release tag prefix");
    targets.push({
      scope: "package",
      artifactType,
      directory: pkg.directory,
      name: artifactIdentity,
      version,
      tag: prefix + version,
    });
  }
  if (includeRepository) {
    const { name, version } = manifest.manifest;
    targets.unshift({
      scope: "repository",
      artifactType: "none",
      directory: ".",
      name,
      version,
      tag: "v" + version,
    });
  }
  const tags = new Set<string>();
  for (const target of targets) {
    if (tags.has(target.tag))
      throw Error("Ambiguous release tag: " + target.tag);
    tags.add(target.tag);
  }
  return targets;
}

/** Prepare only the repository manifest and root lockfile, never workspace versions. */
export function prepareRepositoryRelease(
  root: string,
  version: string,
  write = false,
) {
  const target = discoverReleaseTargets(root, true).find(
    (t) => t.scope === "repository",
  )!;
  if (semver.valid(version) !== version || semver.prerelease(version))
    throw Error("Expected stable repository version");
  if (!semver.valid(target.version) || semver.lt(version, target.version))
    throw Error("Repository version cannot move backward");
  const manifestFile = resolve(root, "package.json");
  const lockFile = resolve(root, "package-lock.json");
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  const lock = JSON.parse(readFileSync(lockFile, "utf8"));
  if (
    lock.version !== target.version ||
    lock.packages?.[""]?.version !== target.version
  )
    throw Error("Root lockfile version mismatch");
  const changelog = readFileSync(resolve(root, "CHANGELOG.md"), "utf8");
  const sections = [...changelog.matchAll(/^## (.+)$/gm)];
  const matches = sections.filter(
    (h) =>
      h[1] === "[" + version + "]" || h[1].startsWith("[" + version + "] - "),
  );
  if (matches.length !== 1)
    throw Error("Expected one reviewed repository changelog section");
  const heading = matches[0];
  const index = sections.indexOf(heading);
  if (
    !changelog
      .slice(
        heading.index + heading[0].length,
        sections[index + 1]?.index ?? changelog.length,
      )
      .trim()
  )
    throw Error("Empty repository release notes");
  const changedFiles =
    version === target.version ? [] : [manifestFile, lockFile];
  if (write && changedFiles.length) {
    manifest.version = version;
    lock.version = version;
    lock.packages[""].version = version;
    writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
    writeFileSync(lockFile, JSON.stringify(lock, null, 2) + "\n");
  }
  return {
    ...target,
    currentVersion: target.version,
    version,
    tag: "v" + version,
    changedFiles,
  };
}

/** Resolve a stable repository version using published repository tags only. */
export function resolveRepositoryVersion(
  current: string,
  releases: { tag_name: string; draft: boolean; prerelease: boolean }[],
  options: { mode: string; bump: string; exact: string; initial: string },
): string {
  const stable = (value: string) =>
    semver.valid(value) === value && !semver.prerelease(value);
  if (!stable(current) || !stable(options.initial))
    throw Error("Invalid stable repository version");
  if (!["patch", "minor", "major"].includes(options.bump))
    throw Error("Repository preparation supports stable bumps only");
  const published = releases
    .filter((r) => !r.draft && !r.prerelease && /^v[0-9]/.test(r.tag_name))
    .map((r) => r.tag_name.slice(1))
    .filter(stable)
    .sort(semver.compare)
    .at(-1);
  let version: string;
  switch (options.mode) {
    case "exact":
      version = options.exact;
      break;
    case "package-json":
      version = current;
      break;
    case "auto":
      version = published
        ? semver.gt(current, published)
          ? current
          : semver.inc(published, options.bump as "patch" | "minor" | "major")!
        : semver.gt(current, options.initial)
          ? current
          : options.initial;
      break;
    case "bump":
      version = semver.inc(
        published && semver.gt(published, current) ? published : current,
        options.bump as "patch" | "minor" | "major",
      )!;
      break;
    default:
      throw Error("Unsupported repository version mode");
  }
  if (
    !stable(version) ||
    semver.lt(version, current) ||
    (published && !semver.gt(version, published))
  )
    throw Error(
      "Repository version must be stable, unpublished and not move backward",
    );
  return version;
}

/** Resolve an explicitly selected extension package without requiring workspace membership. */
export function resolveExtensionReleaseTarget(
  root: string,
  directory: string,
  artifactType: "vscode" | "browser",
  tagPrefix = "v",
  requestedTag = "",
): Extract<ReleaseTarget, { scope: "package" }> {
  if (!["vscode", "browser"].includes(artifactType))
    throw Error("Unsupported extension artifact type");
  const base = resolve(root);
  if (
    !directory ||
    isAbsolute(directory) ||
    directory.includes("\\") ||
    directory.split("/").includes("..")
  )
    throw Error("Invalid extension directory");
  const normalized =
    relative(base, resolve(base, directory)).split(sep).join("/") || ".";
  const manifest = JSON.parse(
    readFileSync(resolve(base, normalized, "package.json"), "utf8"),
  );
  const { name, version } = manifest;
  if (typeof name !== "string" || typeof version !== "string")
    throw Error("Invalid extension package identity");
  if (
    artifactType === "vscode" &&
    (typeof manifest.publisher !== "string" ||
      !manifest.publisher ||
      typeof manifest.engines?.vscode !== "string" ||
      !manifest.engines.vscode ||
      name.startsWith("@"))
  )
    throw Error("Invalid VS Code extension manifest: " + normalized);
  const identity =
    artifactType === "vscode" ? manifest.publisher + "." + name : name;
  artifactName({ type: artifactType, name: identity, version });
  const tag = requestedTag || tagPrefix + version;
  if (!tag || /\s/.test(tag)) throw Error("Invalid release tag");
  return {
    scope: "package",
    artifactType,
    directory: normalized,
    name: identity,
    version,
    tag,
  };
}
