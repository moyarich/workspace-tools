import { createGitCommand } from "../git/command.js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import semver from "semver";
import {
  workspaceDependencyFields,
  type WorkspaceManifest,
} from "../workspace/workspace.js";

/**
 * Determine whether changed files warrant release preparation.
 * @param directory - Workspace-relative package directory.
 * @param files - Changed repository-relative paths.
 * @param previousManifest - Loads the prior manifest for a changed package.json.
 * @param currentManifest - Loads the current manifest.
 * @returns True for source changes or dependency changes; lockfile, changelog, and other manifest-only changes are ignored.
 */
export function hasReleaseFileChanges(
  directory: string,
  files: string[],
  previousManifest: (file: string) => WorkspaceManifest,
  currentManifest: () => WorkspaceManifest,
): boolean {
  const prefix = directory === "." ? "" : directory + "/";
  return files.some((file) => {
    const relative = file.startsWith(prefix) ? file.slice(prefix.length) : file;
    if (relative !== "package.json")
      return relative !== "package-lock.json" && relative !== "CHANGELOG.md";
    const previous = previousManifest(file);
    const current = currentManifest();
    return workspaceDependencyFields.some(
      (field) =>
        JSON.stringify(Object.entries(previous[field] ?? {}).sort()) !==
        JSON.stringify(Object.entries(current[field] ?? {}).sort()),
    );
  });
}

/**
 * Detect dependencies whose declared semantic-version ranges exclude planned local versions.
 * @param manifest - Package manifest to inspect.
 * @param plannedVersions - Map of local package names to proposed versions.
 * @returns True when a valid semver range excludes a planned version.
 */
export function hasIncompatibleWorkspaceDependency(
  manifest: WorkspaceManifest,
  plannedVersions: ReadonlyMap<string, string>,
): boolean {
  return workspaceDependencyFields.some((field) =>
    Object.entries(manifest[field] ?? {}).some(([name, range]) => {
      const version = plannedVersions.get(name);
      return (
        version !== undefined &&
        typeof range === "string" &&
        semver.validRange(range) !== null &&
        !semver.satisfies(version, range)
      );
    }),
  );
}

/** Expand a selection to all transitively incompatible dependents.
 * Version resolution is supplied by the caller and recomputed for each round.
 * Returns the original selection order followed by newly included candidates.
 */
export function expandIncompatibleReleaseDependents<
  T,
  R extends { name: string; version: string },
>(
  eligible: readonly T[],
  selected: readonly T[],
  manifest: (candidate: T) => WorkspaceManifest,
  resolveVersions: (selection: T[]) => R[],
  nameOf: (candidate: T) => string,
): { packages: T[]; resolved: R[]; versions: ReadonlyMap<string, string> } {
  const included = new Map(
    selected.map((candidate) => [nameOf(candidate), candidate]),
  );
  while (true) {
    const packages = [...included.values()];
    const resolved = resolveVersions(packages);
    const versions = new Map(
      resolved.map((record) => [record.name, record.version]),
    );
    let added = false;
    for (const candidate of eligible) {
      const name = nameOf(candidate);
      if (
        !included.has(name) &&
        hasIncompatibleWorkspaceDependency(manifest(candidate), versions)
      ) {
        included.set(name, candidate);
        added = true;
      }
    }
    if (!added) return { packages, resolved, versions };
  }
}

interface DraftCandidate {
  name: string;
  directory: string;
}

/**
 * Select packages changed since their latest package-scoped tag and expand stable bump selections to affected dependents.
 * @typeParam T - Package candidate type.
 * @param root - Git checkout root.
 * @param packages - Candidates to consider.
 * @param bump - Version bump used to detect incompatible dependents; defaults to patch.
 * @returns Selected candidates in input order.
 * @throws Error when Git history or a required manifest cannot be read.
 */
export function selectChangedDraftPackages<T extends DraftCandidate>(
  root: string,
  packages: T[],
  bump = "patch",
): T[] {
  const command = createGitCommand(root);
  const git = (...args: string[]) => command(args);
  const manifests = new Map<string, WorkspaceManifest>();
  function manifest(pkg: T): WorkspaceManifest {
    const cached = manifests.get(pkg.name);
    if (cached) return cached;
    const parsed = JSON.parse(
      readFileSync(resolve(root, pkg.directory, "package.json"), "utf8"),
    ) as WorkspaceManifest;
    manifests.set(pkg.name, parsed);
    return parsed;
  }
  const selected = new Set(
    packages
      .filter((pkg) => {
        const prefix = pkg.directory === "." ? pkg.name : pkg.directory;
        const [latest] = git(
          "tag",
          "--sort=-version:refname",
          "--list",
          prefix + "@*",
          pkg.name + "@*",
        ).split("\n");
        if (!latest) return true;
        const files = git(
          "diff",
          "--name-only",
          latest,
          "HEAD",
          "--",
          pkg.directory,
        )
          .split("\n")
          .filter(Boolean);
        return hasReleaseFileChanges(
          pkg.directory,
          files,
          (file) => JSON.parse(git("show", latest + ":" + file)),
          () => manifest(pkg),
        );
      })
      .map(({ name }) => name),
  );

  if (bump === "major" || bump === "minor" || bump === "patch") {
    const expanded = expandIncompatibleReleaseDependents(
      packages,
      packages.filter((pkg) => selected.has(pkg.name)),
      manifest,
      (candidates) => {
        const versions: { name: string; version: string }[] = [];
        for (const pkg of candidates) {
          const version = semver.coerce(manifest(pkg).version);
          const next = version && semver.inc(version, bump);
          if (next) versions.push({ name: pkg.name, version: next });
        }
        return versions;
      },
      (pkg) => pkg.name,
    );
    for (const pkg of expanded.packages) selected.add(pkg.name);
  }
  return packages.filter(({ name }) => selected.has(name));
}
