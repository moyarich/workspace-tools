import type { GitReleaseBaseline } from "./git-release-notes.js";
import type { GeneratedReleaseChangelog } from "./release-changelog-preparation.js";

/** Package identity and resolved version shared by both release planners. */
export interface PreparedPackage {
  name: string;
  directory: string;
  currentVersion: string;
  version: string;
}

/** Proposed file mutation and the original content used for freshness validation. */
export interface ReleaseFileUpdate {
  file: string;
  content: string;
  original: string | null;
}

export interface PreparationManifest {
  schemaVersion: 1;
  packages: PreparedPackage[];
  changedFiles: string[];
  pending?: string[];
}

export type PreparationSelectionReason =
  "selected" | "approved target" | "dependency propagation";

export interface PreparationPackageDiagnostic {
  name: string;
  publishedVersion: string | null;
  reason: PreparationSelectionReason;
  gitBaseline?: GitReleaseBaseline;
}

export interface PreparationReport {
  packages: PreparationPackageDiagnostic[];
  pending: string[];
  excludedPending: string[];
}

export interface NativeReleasePlan {
  manifest: PreparationManifest;
  updates: ReleaseFileUpdate[];
}

export interface WorkspacePreparationResult {
  manifest: PreparationManifest;
  report: PreparationReport;
  changelogs: GeneratedReleaseChangelog[];
  warnings: string[];
}

export interface WorkspacePreparationPlan extends WorkspacePreparationResult {
  updates: ReleaseFileUpdate[];
}
