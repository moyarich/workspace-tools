import { requestGitHubJson } from "../github-api/json-request.js";
import { parseGitHubResourceId } from "../github-api/resource-id.js";
import { validateStagedReleaseRecord } from "./github-release-response.js";
import { listGitHubReleases } from "./github-releases.js";
import {
  requireKnownGitHubTagRef,
  lookupGitHubTagRef,
} from "./github-tag-ref.js";
import {
  executeGitHubApiBinary,
  githubRepositoryPath,
} from "../github-api/transport.js";
import type { StagedGitHubRelease } from "./finalize-staged-releases.js";
import type { ReleaseAsset } from "../release-publication/release-artifact.js";
import type { Publication } from "../release-publication/publication.js";
import { verifyStagedReleaseArchive } from "./staged-release-archive.js";
import { isFullGitSha } from "../git/reference.js";

/** Compose the repository-scoped staged release API separately from its CLI. */
export function createStagedReleaseApi(
  repository: string,
  progress: (message: string) => void = console.log,
) {
  const root = githubRepositoryPath(repository);
  const get = (path: string) => requestGitHubJson([path]);
  const releasePath = (id: number) =>
    root + "/releases/" + parseGitHubResourceId(id);
  const paginatedReleases = (): StagedGitHubRelease[] =>
    listGitHubReleases(repository).map((record) =>
      validateStagedReleaseRecord(record),
    );
  return {
    listReleases: paginatedReleases,
    updateBody: (id: number, body: string): StagedGitHubRelease => {
      const result = validateStagedReleaseRecord(
        requestGitHubJson(["--method", "PATCH", releasePath(id)], { body }),
        id,
      );
      if (!result.draft || result.body !== body)
        throw Error("Release metadata update not confirmed");
      return result;
    },
    release: (id: number): StagedGitHubRelease =>
      validateStagedReleaseRecord(get(releasePath(id)), id),
    commit: (tag: string): string => {
      const response = get(root + "/commits/" + encodeURIComponent(tag)) as {
        sha?: unknown;
      } | null;
      const sha = response?.sha;
      if (!isFullGitSha(sha)) throw Error("Invalid staged release commit");
      return sha;
    },
    tagExists: (tag: string) =>
      !!tag &&
      requireKnownGitHubTagRef(lookupGitHubTagRef(repository, tag)).state ===
        "present",
    publish: (id: number, tag: string) => {
      const result = validateStagedReleaseRecord(
        requestGitHubJson(["--method", "PATCH", releasePath(id)], {
          draft: false,
          tag_name: tag,
        }),
        id,
      );
      if (result.draft !== false || result.tag_name !== tag)
        throw Error("Release publication not confirmed");
    },

    archive: (
      asset: ReleaseAsset,
      info: Publication,
      companionAssets?: ReleaseAsset[],
    ) =>
      verifyStagedReleaseArchive(
        asset,
        info,
        (entry) => {
          const id = parseGitHubResourceId(entry.id);
          return executeGitHubApiBinary(
            [
              "api",
              "-H",
              "Accept: application/octet-stream",
              root + "/releases/assets/" + id,
            ],
            { maxBuffer: 128 * 1024 * 1024 },
          );
        },
        companionAssets,
        progress,
      ),
  };
}
