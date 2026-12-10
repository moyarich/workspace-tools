import { validateGitHubReleaseRecord } from "./github-release-response.js";
import {
  parseGitHubApiPages,
  githubApiPaginationArgs,
} from "../github-api/pagination.js";
import {
  executeGitHubApi,
  githubRepositoryPath,
} from "../github-api/transport.js";
import type { ReleaseCandidate } from "./find-canonical-release.js";

export type GitHubReleaseListRequest = (args: string[]) => string;

export type GitHubReleaseListResult =
  | { state: "known"; releases: ReleaseCandidate[] }
  | { state: "unknown"; reason: string };

/** Validate every page and release before accepting a complete release inventory. */
export function parseGitHubReleasePages(response: string): ReleaseCandidate[] {
  const pages = parseGitHubApiPages(response);
  const ids = new Set<number>();
  const releases: ReleaseCandidate[] = [];
  for (const page of pages) {
    for (const entry of page) {
      const record = validateGitHubReleaseRecord(entry);
      if (ids.has(record.id))
        throw Error("Invalid or duplicate GitHub release record");
      ids.add(record.id);
      releases.push(record);
    }
  }
  return releases;
}

/** Retrieve all release pages without treating API failures as an empty inventory. */
export function queryGitHubReleases(
  repository: string,
  request: GitHubReleaseListRequest = executeGitHubApi,
): GitHubReleaseListResult {
  const root = githubRepositoryPath(repository);
  try {
    const releases = parseGitHubReleasePages(
      request(githubApiPaginationArgs(root + "/releases?per_page=100")),
    );
    return { state: "known", releases };
  } catch {
    return {
      state: "unknown",
      reason: "Unable to verify complete GitHub release inventory",
    };
  }
}

/** Require a verified release inventory for mutation and resolution operations. */
export function listGitHubReleases(
  repository: string,
  request?: GitHubReleaseListRequest,
): ReleaseCandidate[] {
  const result = queryGitHubReleases(repository, request);
  if (result.state === "unknown") throw Error(result.reason);
  return result.releases;
}
