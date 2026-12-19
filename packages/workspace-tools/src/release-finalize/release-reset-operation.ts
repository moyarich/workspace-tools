import {
  findCanonicalRelease,
  type ReleaseCandidate,
} from "./find-canonical-release.js";
import { verifyRecoveryMutation } from "./recovery-mutation-guard.js";
import { requireKnownGitHubTagRef } from "./github-tag-ref.js";
import {
  createReleaseDeleteOperationApi,
  type ReleaseDeleteOperationApi,
} from "./release-delete-operation.js";
import {
  createGitHubRecoveryMutations,
  type GitHubRecoveryDraftFields,
} from "./github-recovery-mutations.js";

export interface ReleaseResetApi extends ReleaseDeleteOperationApi {
  createDraft: (fields: GitHubRecoveryDraftFields) => void;
}

export interface ReleaseResetRecord extends ReleaseCandidate {
  name?: string | null;
  prerelease?: boolean;
}

/** Bind reset operations to one repository. */
export function createReleaseResetApi(repository: string): ReleaseResetApi {
  return {
    ...createReleaseDeleteOperationApi(repository),
    ...createGitHubRecoveryMutations(repository),
  };
}

/** Recreate a mutable published release as a draft and remove its version tag. */
export function executeReleaseReset(
  api: ReleaseResetApi,
  tag: string,
  releaseId: string,
  dryRun: boolean,
): "preview" | "reset" {
  if (typeof dryRun !== "boolean") throw Error("Invalid reset dry-run flag");
  const releases = api.releases();
  const release: ReleaseResetRecord | null = verifyRecoveryMutation(
    releases,
    tag,
    {
      expectedId: releaseId,
    },
  );
  if (dryRun) return "preview";
  const initialRef = requireKnownGitHubTagRef(api.ref(tag));
  if (release && !release.draft) {
    if (
      findCanonicalRelease(
        releases.filter((record) => record.draft),
        tag,
      )
    )
      throw Error("A matching draft already exists");
    if (
      typeof release.prerelease !== "boolean" ||
      (release.name != null && typeof release.name !== "string")
    )
      throw Error("Invalid original release metadata");
    api.deleteRelease(releaseId);
    verifyRecoveryMutation(api.releases(), tag, { expectedId: "" });
    api.createDraft({
      tag_name: tag,
      name: release.name ?? "",
      body: release.body ?? "",
      prerelease: release.prerelease,
    });
  }
  const current = verifyRecoveryMutation(api.releases(), tag, {
    requireDraft: true,
    ...(release?.draft || !release ? { expectedId: releaseId } : {}),
  });
  if (release && !current) throw Error("Expected draft was not confirmed");
  const liveRef = requireKnownGitHubTagRef(api.ref(tag));
  if (liveRef.state === "present") {
    if (initialRef.state !== "present" || liveRef.sha !== initialRef.sha)
      throw Error("Tag changed during reset");
    api.deleteTag(tag);
  }
  if (requireKnownGitHubTagRef(api.ref(tag)).state !== "absent")
    throw Error("Version tag still exists after reset");
  verifyRecoveryMutation(api.releases(), tag, {
    expectedId: String(current?.id ?? ""),
    requireDraft: true,
  });
  return "reset";
}
