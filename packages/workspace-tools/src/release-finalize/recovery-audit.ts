import type { ReleaseCandidate } from "./find-canonical-release.js";
import {
  queryGitHubReleases,
  type GitHubReleaseListResult,
} from "./github-releases.js";
import { lookupGitHubTagRef, type GitHubTagRef } from "./github-tag-ref.js";

export type RecoveryAuditOperation = "reset" | "restore";
export type RecoveryAuditState = "present" | "absent" | "unknown";

export interface RecoveryAuditRelease extends ReleaseCandidate {
  name?: string | null;
  prerelease?: boolean;
  updated_at?: string | null;
}

export interface RecoveryBeforeSnapshot {
  tag: string;
  tag_state: Exclude<RecoveryAuditState, "unknown">;
  tag_sha: string;
  release: {
    id: number;
    name: string | null;
    draft: boolean;
    immutable: boolean | null;
    prerelease: boolean | null;
    updated_at: string | null;
  } | null;
}

export interface RecoveryAfterSnapshot {
  tag: string | null;
  tag_state: RecoveryAuditState;
  tag_sha?: string;
  release_state: RecoveryAuditState;
  release: RecoveryAuditRelease | null;
}

export interface RecoveryAuditDependencies {
  releases: (repository: string) => GitHubReleaseListResult;
  ref: (repository: string, tag: string) => GitHubTagRef;
}

export interface RecoveryAuditObservation {
  snapshot: RecoveryAfterSnapshot;
  warnings: string[];
}

/** Observe exact tag ownership independently of recovery selection or mutation. */
export function observeRecoveryAudit(
  repository: string,
  tag: string,
  dependencies: RecoveryAuditDependencies = {
    releases: queryGitHubReleases,
    ref: lookupGitHubTagRef,
  },
): RecoveryAuditObservation {
  if (!tag)
    return {
      snapshot: {
        tag: null,
        tag_state: "unknown",
        release_state: "unknown",
        release: null,
      },
      warnings: ["Recovery target was not resolved"],
    };
  const warnings: string[] = [];
  let inventory: GitHubReleaseListResult;
  try {
    inventory = dependencies.releases(repository);
  } catch {
    inventory = {
      state: "unknown",
      reason: "Unable to fetch recovery audit releases",
    };
  }
  let release: RecoveryAuditRelease | null = null;
  let releaseState: RecoveryAuditState = "unknown";
  if (inventory.state === "unknown") warnings.push(inventory.reason);
  else {
    const matches = inventory.releases.filter(
      (record) => record.tag_name === tag,
    );
    if (matches.length > 1)
      warnings.push(
        "Several release records share the tag; audit state is ambiguous",
      );
    else {
      release = matches[0] ?? null;
      releaseState = release ? "present" : "absent";
    }
  }
  let ref: GitHubTagRef;
  try {
    ref = dependencies.ref(repository, tag);
  } catch {
    ref = { state: "unknown", reason: "Unable to verify recovery audit tag" };
  }
  if (ref.state === "unknown") warnings.push(ref.reason);
  return {
    snapshot: {
      tag,
      tag_state: ref.state,
      tag_sha: ref.state === "present" ? ref.sha : "",
      release_state: releaseState,
      release,
    },
    warnings,
  };
}

/** Require verified before-state and retain only original audit metadata. */
export function createRecoveryBeforeSnapshot(
  observation: RecoveryAuditObservation,
): RecoveryBeforeSnapshot {
  const { snapshot, warnings } = observation;
  if (
    !snapshot.tag ||
    snapshot.tag_state === "unknown" ||
    snapshot.release_state === "unknown"
  )
    throw Error("Before-state cannot be verified: " + warnings.join("; "));
  const release = snapshot.release;
  return {
    tag: snapshot.tag,
    tag_state: snapshot.tag_state,
    tag_sha: snapshot.tag_sha ?? "",
    release: release
      ? {
          id: release.id,
          name: release.name ?? null,
          draft: release.draft,
          immutable: release.immutable ?? null,
          prerelease: release.prerelease ?? null,
          updated_at: release.updated_at ?? null,
        }
      : null,
  };
}
