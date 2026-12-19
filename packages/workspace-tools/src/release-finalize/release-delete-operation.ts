import { parseGitHubResourceId } from "../github-api/resource-id.js";
import { isFullGitSha } from "../git/reference.js";
import type { ReleaseCandidate } from "./find-canonical-release.js";
import { listGitHubReleases } from "./github-releases.js";
import {
  lookupGitHubTagRef,
  requireKnownGitHubTagRef,
  type GitHubTagRef,
} from "./github-tag-ref.js";
import { createGitHubRecoveryMutations } from "./github-recovery-mutations.js";
import { verifyRecoveryMutation } from "./recovery-mutation-guard.js";

export interface ReleaseDeleteOperationApi {
  releases: () => ReleaseCandidate[];
  ref: (tag: string) => GitHubTagRef;
  deleteRelease: (id: string) => void;
  deleteTag: (tag: string) => void;
}

export interface ReleaseDeleteExpectation {
  tag: string;
  releaseId: string;
  tagSha: string;
}

/** Bind the read and mutation operations to one repository. */
export function createReleaseDeleteOperationApi(
  repository: string,
): ReleaseDeleteOperationApi {
  return {
    releases: () => listGitHubReleases(repository),
    ref: (tag) => lookupGitHubTagRef(repository, tag),
    ...createGitHubRecoveryMutations(repository),
  };
}

/** Confirm that a live reference matches the resolved identity. */
export function assertReleaseDeleteRef(
  ref: GitHubTagRef,
  expectedSha: string,
): void {
  const known = requireKnownGitHubTagRef(ref);
  const actual = known.state === "present" ? known.sha : "";
  if (
    (known.state === "present" && !isFullGitSha(known.sha)) ||
    actual !== expectedSha
  )
    throw Error("Tag changed since resolution");
}

/** Delete only the exact release and reference selected during resolution. */
export function executeReleaseDelete(
  api: ReleaseDeleteOperationApi,
  expected: ReleaseDeleteExpectation,
): void {
  const { tag, releaseId, tagSha } = expected;
  if (!tag || /[\r\n\0]/.test(tag) || (tagSha && !isFullGitSha(tagSha)))
    throw Error("Invalid deletion expectation");
  if (releaseId) parseGitHubResourceId(releaseId);
  verifyRecoveryMutation(api.releases(), tag, { expectedId: releaseId });
  assertReleaseDeleteRef(api.ref(tag), tagSha);
  if (releaseId) api.deleteRelease(releaseId);
  if (tagSha) {
    verifyRecoveryMutation(api.releases(), tag, { expectedId: "" });
    assertReleaseDeleteRef(api.ref(tag), tagSha);
    api.deleteTag(tag);
  }
}

/** Confirm absence independently after the deletion step. */
export function verifyReleaseDelete(
  api: ReleaseDeleteOperationApi,
  tag: string,
): void {
  if (requireKnownGitHubTagRef(api.ref(tag)).state !== "absent")
    throw Error("Git tag still exists after cleanup");
  verifyRecoveryMutation(api.releases(), tag, { expectedId: "" });
}
