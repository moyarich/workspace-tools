import {
  requestGitHubJson,
  type GitHubApiRequest,
} from "../github-api/json-request.js";
import { parseGitHubResourceId } from "../github-api/resource-id.js";
import {
  executeGitHubApi,
  githubRepositoryPath,
} from "../github-api/transport.js";
import { listGitHubReleases } from "../release-finalize/github-releases.js";
import { validateReleaseRecordResponse } from "../release-finalize/github-release-response.js";
import { validateGitHubReferenceResponse } from "../github-api/reference-response.js";
import type { ReleaseRecordApi } from "./release-record.js";

/** Compose the release-record API using shared transport and response validation. */
export function createReleaseRecordApi(
  repository: string,
  request: GitHubApiRequest = executeGitHubApi,
): ReleaseRecordApi {
  const root = githubRepositoryPath(repository);
  const path = root + "/releases";
  const releasePath = (id: number) => path + "/" + parseGitHubResourceId(id);
  const gh = (args: string[], fields?: Record<string, string | boolean>) =>
    requestGitHubJson(args, fields, request);
  return {
    list: () =>
      listGitHubReleases(repository, request).map((record) =>
        validateReleaseRecordResponse(record),
      ),
    get: (id) => validateReleaseRecordResponse(gh([releasePath(id)]), id),
    create: (fields) =>
      validateReleaseRecordResponse(gh(["--method", "POST", path], fields)),
    update: (id, fields) =>
      validateReleaseRecordResponse(
        gh(["--method", "PATCH", releasePath(id)], fields),
        id,
      ),
    branchCommit: (branch) => {
      if (!branch || /[\r\n\0]/.test(branch))
        throw Error("Invalid release branch");
      const value = gh([root + "/git/ref/heads/" + encodeURIComponent(branch)]);
      try {
        return validateGitHubReferenceResponse(
          value,
          "refs/heads/" + branch,
          "commit",
        ).sha;
      } catch {
        throw Error("Invalid release branch response");
      }
    },
  };
}
