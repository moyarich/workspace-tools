import { workspaceDependencyFields } from "../workspace/workspace.js";
import type {
  NativeReleasePlan,
  PreparationManifest,
  ReleaseFileUpdate,
} from "./preparation-report-types.js";
import { readFileSync } from "node:fs";
import semver from "semver";
import { expandIncompatibleReleaseDependents } from "./release-package-selection.js";
import {
  discoverReleasePreparationPackages,
  selectReleasePreparationPackages,
} from "./release-preparation-packages.js";
import {
  resolveReleaseVersions,
  type ReleaseVersionOptions,
} from "../release-identity/release-versions.ts";

/** Prepare package manifests without publishing, tagging, or creating releases. */
export function planNativeRelease(
  root: string,
  selector: string,
  options: ReleaseVersionOptions,
): NativeReleasePlan {
  const eligible = discoverReleasePreparationPackages(root);
  const selected = selectReleasePreparationPackages(
    root,
    eligible,
    selector,
    options.mode !== "package-json" && options.mode !== "exact",
  );
  if (!selected.length)
    return {
      manifest: { schemaVersion: 1, packages: [], changedFiles: [] },
      updates: [],
    };

  const resolveSelection = (packages: typeof eligible) =>
    resolveReleaseVersions(
      packages.map((p) => ({
        name: p.manifest.name,
        directory: p.directory,
        version: p.manifest.version,
      })),
      options,
    );
  const expanded = expandIncompatibleReleaseDependents(
    eligible,
    selected,
    (pkg) => pkg.manifest,
    resolveSelection,
    (pkg) => pkg.manifest.name,
  );
  const { resolved, versions } = expanded;
  const updates: ReleaseFileUpdate[] = [];
  for (const pkg of eligible) {
    // Private applications consume local workspace packages; preparing a
    // release must not pin their dependency declarations to published versions.
    if (pkg.manifest.private === true || !versions.has(pkg.manifest.name))
      continue;
    const file = pkg.file;
    const original = readFileSync(file, "utf8");
    const manifest = JSON.parse(original);
    let changed = false;
    const next = versions.get(pkg.manifest.name);
    if (next && next !== manifest.version) {
      manifest.version = next;
      changed = true;
    }
    for (const field of workspaceDependencyFields) {
      for (const [name, version] of versions) {
        const prior = manifest[field]?.[name];
        if (
          typeof prior !== "string" ||
          /^(file:|workspace:|link:|npm:)/.test(prior)
        )
          continue;
        if (semver.validRange(prior) && semver.satisfies(version, prior))
          continue;
        const prefix = prior.startsWith("^")
          ? "^"
          : prior.startsWith("~")
            ? "~"
            : "";
        if (prior !== prefix + version) {
          manifest[field][name] = prefix + version;
          changed = true;
        }
      }
    }
    if (changed)
      updates.push({
        file,
        content: JSON.stringify(manifest, null, 2) + "\n",
        original,
      });
  }
  const manifest: Omit<PreparationManifest, "changedFiles"> = {
    schemaVersion: 1,
    packages: resolved.map((p) => ({
      name: p.name,
      directory: p.directory,
      currentVersion: p.currentVersion,
      version: p.version,
    })),
  };
  return {
    manifest: { ...manifest, changedFiles: updates.map((u) => u.file) },
    updates,
  };
}
