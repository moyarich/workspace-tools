import type {
  PreparationManifest,
  PreparationReport,
  ReleaseFileUpdate,
  WorkspacePreparationPlan,
  WorkspacePreparationResult,
} from "./preparation-report-types.js";
import {
  isStableReleaseVersionMode,
  isStableReleaseVersionBump,
  type ReleaseVersionMode,
  type ReleaseVersionBump,
} from "../release-identity/release-versions.js";
import { resolve } from "node:path";
import {
  loadReleasePreparationState,
  type ReleasePreparationState,
} from "./release-preparation-state.js";
import { applyReleaseFileUpdates } from "./release-file-updates.js";
import { planNativeRelease } from "./prepare-release.js";
import { planChangesetsRelease } from "./changesets-engine.js";
import {
  prepareReleaseChangelogs,
  type GeneratedReleaseChangelog,
} from "./release-changelog-preparation.js";
import {
  discoverPublishedVersions,
  PublicationLookupError,
} from "./publication-state.ts";
import semver from "semver";
import { draftPlanningPackages } from "./draft-planning-packages.ts";
import {
  discoverReleasePreparationPackages,
  selectReleasePreparationPackages,
} from "./release-preparation-packages.js";
import { createGitCommand } from "../git/command.js";

export interface WorkspacePrepareReleaseOptions {
  package: string;
  versionMode: ReleaseVersionMode;
  versionBump: ReleaseVersionBump;
  initialVersion: string;
  exactVersion: string;
  draftScope?: boolean;
  write?: boolean;
  manifest?: string;
  report?: string;
  changelog?: boolean;
  changelogFromGit?: boolean;
  changelogOutput: "file" | "stdout" | "json";
  changesetsState?: string;
}

/** Execute release preparation with explicit options. */
export async function planWorkspacePrepareRelease(
  values: WorkspacePrepareReleaseOptions,
  root = process.cwd(),
): Promise<WorkspacePreparationPlan> {
  // Exact versions, package-json mode and prereleases retain their established resolver.
  const supportsChangesets =
    isStableReleaseVersionMode(values.versionMode) &&
    isStableReleaseVersionBump(values.versionBump);
  if (!supportsChangesets && values.changesetsState)
    throw new Error(
      "Release state cannot be applied to native-only version modes",
    );
  const outputNotes = values.changelogOutput !== "file";
  if (
    values.draftScope &&
    (!supportsChangesets ||
      values.write ||
      values.package === "all" ||
      values.changesetsState ||
      values.report ||
      values.changelog ||
      values.changelogFromGit ||
      outputNotes)
  )
    throw new Error("Draft scope requires a single read-only automatic plan");
  let updates: ReleaseFileUpdate[] = [];
  const warnings: string[] = [];
  const generatedChangelogs: GeneratedReleaseChangelog[] = [];
  let report: PreparationReport = {
    packages: [],
    pending: [],
    excludedPending: [],
  };
  if (values.report && !supportsChangesets)
    throw new Error(
      "Preparation diagnostics require the stable Changesets engine",
    );
  if (
    (values.changelog || values.changelogFromGit || outputNotes) &&
    !supportsChangesets
  )
    throw new Error("Changelog flags require the stable Changesets engine");
  let manifest: PreparationManifest;
  if (supportsChangesets) {
    manifest = await prepareWithChangesets();
  } else {
    const native = planNativeRelease(root, values.package, {
      mode: values.versionMode,
      bump: values.versionBump,
      initialVersion: values.initialVersion,
      exactVersion: values.exactVersion,
    });
    manifest = native.manifest;
    updates = native.updates;
  }
  return {
    manifest,
    report,
    changelogs: generatedChangelogs,
    warnings,
    updates,
  };

  async function prepareWithChangesets(): Promise<PreparationManifest> {
    const state: ReleasePreparationState = values.changesetsState
      ? loadReleasePreparationState(resolve(root, values.changesetsState))
      : {};
    const eligible = discoverReleasePreparationPackages(root);
    const selected = selectReleasePreparationPackages(
      root,
      eligible,
      values.package,
      true,
    );
    if (!selected.length && !Object.keys(state.approvedTargets ?? {}).length)
      return { schemaVersion: 1, packages: [], changedFiles: [] };
    const planningPackages = values.draftScope
      ? draftPlanningPackages(eligible, selected)
      : eligible;
    let publishedVersions;
    try {
      publishedVersions =
        state.publishedVersions ??
        discoverPublishedVersions(
          root,
          values.draftScope
            ? [
                ...selected,
                ...planningPackages.filter((p) => !selected.includes(p)),
              ]
            : planningPackages,
        );
    } catch (error) {
      // A provisional draft is not evidence of publication. Only the selected
      // untagged target may use this path; preparation and writes remain strict.
      const target = selected[0];
      if (
        !values.draftScope ||
        values.versionMode !== "auto" ||
        selected.length !== 1 ||
        !(error instanceof PublicationLookupError) ||
        !error.notFound ||
        error.packageName !== target.manifest.name
      )
        throw error;
      const prefixes = [target.manifest.name + "@", target.directory + "@"];
      if (target.directory === ".") prefixes.push("v");
      const tags = createGitCommand(root)([
        "tag",
        "--list",
        ...prefixes.map((p) => p + "*"),
      ]);
      const current = target.manifest.version;
      const initial = values.initialVersion;
      if (
        tags ||
        !semver.valid(current) ||
        semver.prerelease(current) ||
        !semver.valid(initial) ||
        semver.prerelease(initial)
      )
        throw error;
      const version = semver.gt(current, initial) ? current : initial;
      warnings.push(
        "::warning::Registry publication state is unverified for " +
          target.manifest.name +
          "; proposing a provisional draft only. Verify publication before preparation.",
      );
      return {
        schemaVersion: 1,
        packages: [
          {
            name: target.manifest.name,
            directory: target.directory,
            currentVersion: current,
            version,
          },
        ],
        changedFiles: [],
      };
    }
    if (
      !isStableReleaseVersionMode(values.versionMode) ||
      !isStableReleaseVersionBump(values.versionBump)
    )
      throw new Error("Changesets requires stable auto/bump modes");
    const allChangelogs =
      values.changelog || values.changelogFromGit || outputNotes;
    const plan = await planChangesetsRelease(root, planningPackages, selected, {
      mode: values.versionMode,
      bump: values.versionBump,
      initialVersion: values.initialVersion,
      publishedVersions,
      approvedTargets: state.approvedTargets,
      generateDependencyNotes: allChangelogs || state.changelogs !== undefined,
    });
    const selectedNames = new Set(selected.map((p) => p.manifest.name));
    const approved = state.approvedTargets ?? {};
    const preparedNotes = prepareReleaseChangelogs(
      root,
      plan,
      publishedVersions,
      {
        all: allChangelogs,
        fromGit: values.changelogFromGit,
        outputNotes,
        changelogs: state.changelogs,
      },
    );
    generatedChangelogs.push(...preparedNotes.changelogs);
    plan.updates.push(...preparedNotes.updates);
    const baselines = preparedNotes.baselines;
    if (values.write) {
      const excluded = new Set(state.excludedPending ?? []);
      const unresolved = plan.pending.filter((name) => !excluded.has(name));
      if (unresolved.length)
        throw new Error(
          "Review pending packages before writing: " + unresolved.join(", "),
        );
    }
    updates = plan.updates;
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
}

/** Plan and optionally apply a release using the shared transactional writer. */
export async function runWorkspacePrepareRelease(
  values: WorkspacePrepareReleaseOptions,
  root = process.cwd(),
): Promise<WorkspacePreparationResult> {
  const plan = await planWorkspacePrepareRelease(values, root);
  if (values.write) applyWorkspaceReleasePlan(root, plan);
  return {
    manifest: plan.manifest,
    report: plan.report,
    changelogs: plan.changelogs,
    warnings: plan.warnings,
  };
}

/** Apply a reviewed workspace plan only when all pending packages are resolved. */
export function applyWorkspaceReleasePlan(
  root: string,
  plan: WorkspacePreparationPlan,
): void {
  if (plan.warnings.length)
    throw new Error("Cannot apply provisional release plan");
  const excluded = new Set(plan.report.excludedPending);
  const unresolved = plan.report.pending.filter((name) => !excluded.has(name));
  if (unresolved.length)
    throw new Error(
      "Review pending packages before writing: " + unresolved.join(", "),
    );
  applyReleaseFileUpdates(root, plan.updates);
}
