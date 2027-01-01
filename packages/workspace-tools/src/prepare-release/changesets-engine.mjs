import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { resolve, relative, isAbsolute, sep } from "node:path";
import { assembleReleasePlan } from "@changesets/assemble-release-plan";
import { applyReleasePlan } from "@changesets/apply-release-plan";
import { defaultConfig } from "@changesets/config";
import semver from "semver";

const config = {
  ...defaultConfig,
  changelog: false,
  commit: false,
  format: false,
  privatePackages: { version: false, tag: false },
  ___experimentalUnsafeOptions_WILL_CHANGE_IN_PATCH: {
    ...defaultConfig.___experimentalUnsafeOptions_WILL_CHANGE_IN_PATCH,
    updateInternalDependents: "out-of-range",
    onlyUpdatePeerDependentsWhenOutOfRange: true,
  },
};
const bumpTypes = ["patch", "minor", "major"];

// The caller supplies verified publication state. No release is inferred from
// a Git tag alone. Explicit null denotes a verified unpublished package;
// missing publication state is not equivalent to null. Unsupported inputs fail before any real file changes.
export async function planChangesetsRelease(root, eligible, selected, options) {
  if (
    !["auto", "bump"].includes(options.mode) ||
    !bumpTypes.includes(options.bump ?? "patch")
  )
    throw new Error(
      "Changesets engine supports stable auto/bump modes only; use native for other modes",
    );
  const published = options.publishedVersions;
  if (!published || typeof published !== "object" || Array.isArray(published))
    throw new Error("Changesets engine requires verified published versions");
  const selectedNames = new Set(selected.map((p) => p.manifest.name));
  const approved = options.approvedTargets ?? {};
  const originals = new Map(eligible.map((p) => [p.manifest.name, p]));
  for (const name of Object.keys(approved)) {
    if (!originals.has(name))
      throw new Error("Unknown approved package: " + name);
    selectedNames.add(name);
  }
  const initial = options.initialVersion ?? "0.1.0";
  if (!semver.valid(initial) || semver.prerelease(initial))
    throw new Error("Invalid initial stable version");
  const firstTargets = new Map();
  const scratch = mkdtempSync(resolve(tmpdir(), "workspace-release-plan-"));
  try {
    const packages = [];
    const requests = [];
    for (const pkg of eligible) {
      const { name, version } = pkg.manifest;
      const known = Object.hasOwn(published, name);
      const first = known && published[name] === null;
      let baseline = known ? published[name] : undefined;
      if (
        (!first && (!semver.valid(baseline) || semver.prerelease(baseline))) ||
        !semver.valid(version) ||
        semver.prerelease(version)
      )
        throw new Error(
          "Missing or unsupported stable publication state for " +
            name +
            "; use native for prereleases",
        );
      if (!first && semver.lt(version, baseline))
        throw new Error("Manifest behind published version: " + name);
      if (first) {
        // A synthetic predecessor is planning-only, never publication metadata.
        const minimum =
          options.mode === "bump"
            ? semver.inc(version, options.bump ?? "patch")
            : semver.gt(version, initial)
              ? version
              : initial;
        const target = Object.hasOwn(approved, name) ? approved[name] : minimum;
        if (
          !semver.valid(target) ||
          semver.prerelease(target) ||
          semver.lt(target, version) ||
          (selected.some((p) => p.manifest.name === name) &&
            options.mode === "auto" &&
            semver.lt(target, minimum))
        )
          throw new Error("Invalid initial release target: " + name);
        if (!selectedNames.has(name)) baseline = version;
        else {
          const { major, minor, patch } = semver.parse(target);
          baseline = patch
            ? major + "." + minor + "." + (patch - 1)
            : minor
              ? major + "." + (minor - 1) + ".0"
              : major
                ? major - 1 + ".0.0"
                : null;
          if (!baseline)
            throw new Error(
              "Initial target requires native exact-version path: " + name,
            );
          firstTargets.set(name, target);
        }
      }
      const directory = relative(root, resolve(root, pkg.directory));
      if (
        isAbsolute(directory) ||
        directory === ".." ||
        directory.startsWith(".." + sep)
      )
        throw new Error("Package directory escapes workspace: " + name);
      const dir = resolve(scratch, directory);
      mkdirSync(dir, { recursive: true });
      const original = readFileSync(pkg.file, "utf8");
      const packageJson = JSON.parse(original);
      writeFileSync(resolve(dir, "package.json"), original);
      // Prevent Changesets from modifying private manifests or the actual checkout.
      packages.push({
        dir,
        packageJson: { ...packageJson, version: baseline },
      });
      if (!selectedNames.has(name)) continue;
      const minimum = first
        ? firstTargets.get(name)
        : semver.inc(
            baseline,
            options.mode === "auto" ? "patch" : (options.bump ?? "patch"),
          );
      const approvedTarget = Object.hasOwn(approved, name)
        ? approved[name]
        : undefined;
      const target =
        approvedTarget ?? (semver.gt(version, minimum) ? version : minimum);
      if (
        !semver.valid(target) ||
        semver.lt(target, version) ||
        (selected.some((p) => p.manifest.name === name) &&
          semver.lt(target, minimum))
      )
        throw new Error("Invalid or conflicting target: " + name);
      let type = bumpTypes.find(
        (bump) => semver.inc(baseline, bump) === target,
      );
      if (!type) {
        // Advanced manifests can be several releases ahead of the verified
        // published version. Give Changesets a synthetic predecessor in its
        // isolated planning graph; the real manifest remains unchanged.
        const parsed = semver.parse(target);
        const predecessor = parsed.patch > 0
          ? `${parsed.major}.${parsed.minor}.${parsed.patch - 1}`
          : parsed.minor > 0
            ? `${parsed.major}.${parsed.minor - 1}.0`
            : parsed.major > 0
              ? `${parsed.major - 1}.0.0`
              : null;
        if (!predecessor || !semver.gt(predecessor, baseline))
          throw new Error("Target requires native exact-version path: " + name);
        packages[packages.length - 1].packageJson.version = predecessor;
        type = bumpTypes.find(
          (bump) => semver.inc(predecessor, bump) === target,
        );
        if (!type)
          throw new Error("Target requires native exact-version path: " + name);
      }
      requests.push({
        id: "workspace-release-" + requests.length,
        summary: "",
        releases: [{ name, type }],
      });
    }
    // Changesets requires a rootPackage to construct its dependency graph.
    // Use a synthetic root for planning/application so that the real root
    // manifest is not edited a second time (including publishable roots).
    const rootDir = resolve(scratch, ".changesets-graph-root");
    mkdirSync(rootDir, { recursive: true });
    const rootPackage = {
      dir: rootDir,
      packageJson: {
        name: "workspace-tools-graph-root",
        version: "0.0.0",
        private: true,
      },
    };
    if (originals.has(rootPackage.packageJson.name))
      throw new Error("Reserved graph root package name");
    writeFileSync(
      resolve(rootDir, "package.json"),
      JSON.stringify(rootPackage.packageJson) + "\n",
    );
    const workspace = {
      rootDir: scratch,
      rootPackage,
      packages,
      tool: { type: "npm" },
    };
    const plan = assembleReleasePlan(requests, workspace, config, undefined);
    const releases = plan.releases
      .filter((r) => r.type !== "none")
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const release of releases) {
      const actual = originals.get(release.name);
      if (!actual || semver.lt(release.newVersion, actual.manifest.version))
        throw new Error("Release would downgrade manifest: " + release.name);
      if (
        published[release.name] === null &&
        firstTargets.get(release.name) !== release.newVersion
      )
        throw new Error(
          "Unpublished dependent requires explicit initial release selection: " +
            release.name,
        );
      if (
        Object.hasOwn(approved, release.name) &&
        approved[release.name] !== release.newVersion
      )
        throw new Error("Approved target conflicts with plan: " + release.name);
    }
    // Dependency-only entries must not roll back an already advanced manifest.
    for (const release of plan.releases) {
      if (release.type === "none") {
        release.oldVersion = originals.get(release.name).manifest.version;
        release.newVersion = release.oldVersion;
      }
    }
    // Apply to original manifest contents, not normalized version snapshots.
    const actualWorkspace = {
      ...workspace,
      packages: packages.map((p) => ({
        ...p,
        packageJson: JSON.parse(
          readFileSync(resolve(p.dir, "package.json"), "utf8"),
        ),
      })),
    };
    // Generate native dependency-note lines in scratch only, before the
    // structural adapter merges reviewed notes into the real changelog.
    let applicationConfig = config;
    if (options.generateDependencyNotes) {
      execFileSync("git", ["init", "-q"], { cwd: scratch, stdio: "pipe" });
      const formatter = resolve(rootDir, "formatter.mjs");
      writeFileSync(
        formatter,
        'export const getReleaseLine = () => "";\nexport const getDependencyReleaseLine = (_, dependencies) => dependencies.map((d) => "- Updated " + d.name + " to " + d.newVersion + ".").join("\\n");\n',
      );
      applicationConfig = {
        ...config,
        changelog: [pathToFileURL(formatter).href, null],
      };
    }
    await applyReleasePlan(plan, actualWorkspace, applicationConfig);
    const dependencyNotes = Object.create(null);
    if (options.generateDependencyNotes) {
      for (const release of releases) {
        const pkg = packages.find((p) => p.packageJson.name === release.name);
        const log = readFileSync(resolve(pkg.dir, "CHANGELOG.md"), "utf8");
        const lines = log
          .split("\n")
          .filter((line) => line.startsWith("- Updated "));
        if (lines.length)
          dependencyNotes[release.name] = "### Changed\n\n" + lines.join("\n");
      }
    }
    const updates = [];
    for (const pkg of eligible) {
      const dir = resolve(
        scratch,
        relative(root, resolve(root, pkg.directory)),
      );
      const content = readFileSync(resolve(dir, "package.json"), "utf8");
      const original = readFileSync(pkg.file, "utf8");
      if (content !== original) updates.push({ file: pkg.file, content });
    }
    // Report ahead-of-published packages not selected for release. The CLI
    // requires explicit reconciliation before writing; preview stays read-only.
    const planned = new Set(releases.map((r) => r.name));
    const pending = eligible
      .filter(
        (p) =>
          !planned.has(p.manifest.name) &&
          published[p.manifest.name] !== null &&
          semver.gt(p.manifest.version, published[p.manifest.name]),
      )
      .map((p) => p.manifest.name);
    return {
      packages: releases.map((r) => {
        const p = originals.get(r.name);
        return {
          name: r.name,
          directory: p.directory,
          currentVersion: p.manifest.version,
          version: r.newVersion,
        };
      }),
      updates,
      pending,
      dependencyNotes,
    };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
