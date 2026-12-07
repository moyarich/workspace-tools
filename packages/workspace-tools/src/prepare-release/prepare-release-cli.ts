import { Command, Option } from "commander";
import { existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { prepareRelease, hasChangesSinceRelease } from "./prepare-release.ts";
import { planChangesetsRelease } from "./changesets-engine.mjs";
import { gitReleaseNotes } from "./git-release-notes.mjs";
import {
  finalizeChangelog,
  releaseChangelogEntry,
} from "./keep-a-changelog.mjs";
import { discoverPublishedVersions } from "./publication-state.mjs";
import { workspacePackages, packageInfo } from "../workspace/workspace.ts";
import { execFileSync } from "node:child_process";
const command = new Command("workspace-prepare-release")
  .requiredOption(
    "--package <selector>",
    "Publishable workspace name/directory or all",
  )
  .addOption(
    new Option("--version-mode <mode>")
      .choices(["auto", "bump", "package-json", "exact"])
      .default("auto"),
  )
  .addOption(
    new Option("--version-bump <bump>")
      .choices([
        "patch",
        "minor",
        "major",
        "prepatch",
        "preminor",
        "premajor",
        "prerelease",
      ])
      .default("patch"),
  )
  .option("--initial-version <version>", "Initial release version", "0.1.0")
  .option("--exact-version <version>", "Exact release version", "")
  .option("--write", "Write manifests and package-lock.json; otherwise preview")
  .option("--manifest <path>", "Write release manifest JSON")
  .option(
    "--report <path>",
    "Write separate stable Changesets preparation diagnostics JSON",
  )
  .addOption(
    new Option(
      "--engine <engine>",
      "Deprecated: internal planner is selected automatically",
    )
      .choices(["native", "changesets"])
      .hideHelp(),
  )
  .option("--changelog", "Finalize changelogs for all planned releases")
  .option(
    "--changelog-from-git",
    "Include package-scoped Git commit notes (implies --changelog)",
  )
  .addOption(
    new Option(
      "--changelog-output <mode>",
      "Changelog destination (file, Markdown stdout, or JSON)",
    )
      .choices(["file", "stdout", "json"])
      .default("file"),
  )
  .option(
    "--changesets-state <path>",
    "Optional verified publication state and approvedTargets/excludedPending/changelogs",
  );
command.parse();
const values = command.opts();
// Exact versions, package-json mode and prereleases retain their established resolver.
const supportsChangesets =
  ["auto", "bump"].includes(values.versionMode) &&
  ["patch", "minor", "major"].includes(values.versionBump);
if (!supportsChangesets && values.changesetsState)
  throw new Error(
    "Release state cannot be applied to native-only version modes",
  );
const outputNotes = values.changelogOutput !== "file";
const generatedChangelogs = [];
let report = { packages: [], pending: [], excludedPending: [] };
if (values.report && !supportsChangesets)
  throw new Error(
    "Preparation diagnostics require the stable Changesets engine",
  );
if (
  (values.changelog || values.changelogFromGit || outputNotes) &&
  !supportsChangesets
)
  throw new Error("Changelog flags require the stable Changesets engine");
const result = supportsChangesets
  ? await prepareWithChangesets()
  : prepareRelease(
      process.cwd(),
      values.package,
      {
        mode: values.versionMode,
        bump: values.versionBump,
        initialVersion: values.initialVersion,
        exactVersion: values.exactVersion,
      },
      values.write === true,
    );
if (values.manifest)
  writeFileSync(
    resolve(values.manifest),
    JSON.stringify(result, null, 2) + "\n",
  );
if (values.report)
  writeFileSync(resolve(values.report), JSON.stringify(report, null, 2) + "\n");
if (values.changelogOutput === "stdout") {
  process.stdout.write(
    generatedChangelogs
      .map(({ name, markdown }) => "# " + name + "\n\n" + markdown.trimEnd())
      .join("\n\n") + (generatedChangelogs.length ? "\n" : ""),
  );
} else if (values.changelogOutput === "json") {
  console.log(
    JSON.stringify({ ...result, changelogs: generatedChangelogs }, null, 2),
  );
} else {
  console.log(JSON.stringify(result, null, 2));
}

async function prepareWithChangesets() {
  const root = process.cwd();
  const state = values.changesetsState
    ? JSON.parse(readFileSync(resolve(values.changesetsState), "utf8"))
    : {};
  if (!state || typeof state !== "object" || Array.isArray(state))
    throw new Error("Invalid release state");
  const eligible = workspacePackages(root).filter(
    (p) => p.manifest.private !== true,
  );
  const rootManifest = JSON.parse(
    readFileSync(resolve(root, "package.json"), "utf8"),
  );
  if (rootManifest.private !== true) eligible.unshift(packageInfo(root, "."));
  const selected =
    values.package === "all"
      ? eligible.filter((p) => hasChangesSinceRelease(root, p))
      : eligible.filter((p) =>
          [
            p.directory,
            p.manifest.name,
            p.directory.split("/").at(-1),
          ].includes(values.package),
        );
  if (!selected.length && values.package !== "all")
    throw new Error("No publishable package matches " + values.package);
  if (!selected.length && !Object.keys(state.approvedTargets ?? {}).length)
    return { schemaVersion: 1, packages: [], changedFiles: [] };
  const publishedVersions = Object.hasOwn(state, "publishedVersions")
    ? state.publishedVersions
    : discoverPublishedVersions(root, eligible);
  const allChangelogs =
    values.changelog || values.changelogFromGit || outputNotes;
  const plan = await planChangesetsRelease(root, eligible, selected, {
    mode: values.versionMode,
    bump: values.versionBump,
    initialVersion: values.initialVersion,
    publishedVersions,
    approvedTargets: state.approvedTargets,
    generateDependencyNotes: allChangelogs || state.changelogs !== undefined,
  });
  const selectedNames = new Set(selected.map((p) => p.manifest.name));
  const approved = state.approvedTargets ?? {};
  const baselines = new Map();
  // Changelog preparation is explicitly enabled by the supplied state.
  // Existing consumers keep the manifest-only behavior.
  if (allChangelogs || state.changelogs !== undefined) {
    const changelogs = state.changelogs === undefined ? {} : state.changelogs;
    if (
      !changelogs ||
      typeof changelogs !== "object" ||
      Array.isArray(changelogs)
    )
      throw new Error("Invalid changelog state");
    const releaseNames = new Set(plan.packages.map((p) => p.name));
    for (const name of Object.keys(changelogs)) {
      if (!releaseNames.has(name))
        throw new Error(
          "Changelog requested for package outside release plan: " + name,
        );
    }
    for (const pkg of plan.packages) {
      if (!allChangelogs && !Object.hasOwn(changelogs, pkg.name)) continue;
      const entry = Object.hasOwn(changelogs, pkg.name)
        ? changelogs[pkg.name]
        : {};
      if (
        !entry ||
        typeof entry !== "object" ||
        (entry.notes !== undefined && typeof entry.notes !== "string")
      )
        throw new Error("Invalid reviewed changelog notes: " + pkg.name);
      const file = resolve(root, pkg.directory, "CHANGELOG.md");
      const original = existsSync(file) ? readFileSync(file, "utf8") : "";
      const gitNotes = values.changelogFromGit
        ? gitReleaseNotes(root, pkg, publishedVersions[pkg.name], (baseline) =>
            baselines.set(pkg.name, baseline),
          )
        : "";
      const reviewed = [entry.notes, gitNotes, plan.dependencyNotes[pkg.name]]
        .filter(Boolean)
        .join("\n\n");
      const content = finalizeChangelog(
        original,
        pkg.version,
        reviewed,
        entry.links,
      );
      if (outputNotes) {
        generatedChangelogs.push({
          name: pkg.name,
          version: pkg.version,
          ...releaseChangelogEntry(content, pkg.version),
        });
      } else if (content !== original) {
        plan.updates.push({ file, content });
      }
    }
  }
  if (values.write) {
    const excluded = new Set(state.excludedPending ?? []);
    const unresolved = plan.pending.filter((name) => !excluded.has(name));
    if (unresolved.length)
      throw new Error(
        "Review pending packages before writing: " + unresolved.join(", "),
      );
    const lock = resolve(root, "package-lock.json");
    const originals = new Map(
      plan.updates.map(({ file }) => [
        file,
        existsSync(file) ? readFileSync(file) : null,
      ]),
    );
    const originalLock = existsSync(lock) ? readFileSync(lock) : null;
    try {
      for (const { file, content } of plan.updates)
        writeFileSync(file, content);
      if (
        plan.updates.some(
          ({ file }) =>
            file.endsWith("/package.json") || file.endsWith("\\package.json"),
        )
      )
        execFileSync(
          "npm",
          [
            "install",
            "--package-lock-only",
            "--ignore-scripts",
            "--no-audit",
            "--no-fund",
          ],
          { cwd: root, stdio: ["ignore", "pipe", "inherit"] },
        );
    } catch (error) {
      for (const [file, content] of originals) {
        if (content === null) rmSync(file, { force: true });
        else writeFileSync(file, content);
      }
      if (originalLock) writeFileSync(lock, originalLock);
      else rmSync(lock, { force: true });
      throw error;
    }
  }
  report = {
    packages: plan.packages.map((pkg) => ({
      name: pkg.name,
      publishedVersion: publishedVersions[pkg.name],
      reason: selectedNames.has(pkg.name)
        ? "selected"
        : Object.hasOwn(approved, pkg.name)
          ? "approved target"
          : "dependency propagation",
      ...(baselines.has(pkg.name)
        ? { gitBaseline: baselines.get(pkg.name) }
        : {}),
    })),
    pending: plan.pending,
    excludedPending: plan.pending.filter((name) =>
      (state.excludedPending ?? []).includes(name),
    ),
  };
  return {
    schemaVersion: 1,
    packages: plan.packages,
    changedFiles: plan.updates.map((u) => u.file),
    pending: plan.pending,
  };
}
