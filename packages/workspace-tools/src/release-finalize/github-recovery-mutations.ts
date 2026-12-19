import {
  requestGitHubJson,
  type GitHubApiRequest,
} from "../github-api/json-request.js";
import { parseGitHubResourceId } from "../github-api/resource-id.js";
import { validateGitHubReleaseRecord } from "./github-release-response.js";
import {
  executeGitHubApi,
  githubRepositoryPath,
} from "../github-api/transport.js";

export interface GitHubRecoveryDraftFields {
  tag_name: string;
  name: string;
  body: string;
  prerelease: boolean;
}

/** Create or delete exact release records and tags through the GitHub API. */
export function createGitHubRecoveryMutations(
  repository: string,
  request: GitHubApiRequest = executeGitHubApi,
) {
  const root = githubRepositoryPath(repository);
  return {
    deleteRelease(id: string): void {
      request([
        "api",
        "--method",
        "DELETE",
        root + "/releases/" + parseGitHubResourceId(id),
      ]);
    },
    createDraft(fields: GitHubRecoveryDraftFields): void {
      const result = validateGitHubReleaseRecord(
        requestGitHubJson(
          ["--method", "POST", root + "/releases"],
          { ...fields, draft: true },
          request,
        ),
      );
      if (
        !result.draft ||
        result.tag_name !== fields.tag_name ||
        result.body !== fields.body
      )
        throw Error("Recovery draft creation not confirmed");
    },
    deleteTag(tag: string): void {
      if (!tag || /[\r\n\0]/.test(tag)) throw Error("Invalid release tag");
      request([
        "api",
        "--method",
        "DELETE",
        root + "/git/refs/tags/" + encodeURIComponent(tag),
      ]);
    },
  };
}
