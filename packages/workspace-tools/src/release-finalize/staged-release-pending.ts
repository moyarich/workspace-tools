import { parseGitHubResourceId } from "../github-api/resource-id.js";
import {
  validatePublication,
  type Publication,
} from "../release-publication/publication.js";
import {
  recordPendingPublication,
  type StagedReleaseApi,
} from "./finalize-staged-releases.js";

export interface StagedPendingInput {
  releaseId: number;
  publication: Publication;
}

/** Record pending publication only for the explicitly selected draft. */
export async function markStagedReleasePending(
  input: StagedPendingInput,
  api: Pick<
    StagedReleaseApi,
    "release" | "commit" | "tagExists" | "archive" | "updateBody"
  >,
): Promise<void> {
  parseGitHubResourceId(input.releaseId);
  const release = await api.release(input.releaseId);
  if (!release.draft || release.id !== input.releaseId)
    throw Error("Release identity changed");
  const publication = validatePublication(input.publication, release);
  await recordPendingPublication(release, publication, api);
}
