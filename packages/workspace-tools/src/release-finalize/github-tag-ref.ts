import { validateGitHubReferenceResponse } from "../github-api/reference-response.js";
import { githubApiHttpStatus } from "../github-api/http-error.js";
import {
  executeGitHubApi,
  githubRepositoryPath,
} from "../github-api/transport.js";

export type GitHubTagRef =
  | { state: "present"; sha: string }
  | { state: "absent" }
  | { state: "unknown"; reason: string };

export type GitHubTagRefRequest = (path: string) => string;

/** Query an exact Git tag, preserving unknown state on API or decoding failure. */
export function lookupGitHubTagRef(
  repository: string,
  tag: string,
  request: GitHubTagRefRequest = (path) => executeGitHubApi(["api", path]),
): GitHubTagRef {
  const root = githubRepositoryPath(repository);
  if (!tag || /[\r\n\0]/.test(tag))
    throw Error("Invalid GitHub tag lookup identity");
  let response: string;
  try {
    response = request(root + "/git/ref/tags/" + encodeURIComponent(tag));
  } catch (error) {
    if (githubApiHttpStatus(error) === 404) return { state: "absent" };
    return { state: "unknown", reason: "GitHub tag lookup failed" };
  }
  let value: unknown;
  try {
    value = JSON.parse(response);
  } catch {
    return { state: "unknown", reason: "Invalid GitHub tag reference JSON" };
  }
  try {
    const { sha } = validateGitHubReferenceResponse(value, "refs/tags/" + tag);
    return { state: "present", sha };
  } catch {
    return {
      state: "unknown",
      reason: "Invalid GitHub tag reference response",
    };
  }
}

/** Require confirmed tag state before making a release mutation. */
export function requireKnownGitHubTagRef(
  result: GitHubTagRef,
): Exclude<GitHubTagRef, { state: "unknown" }> {
  if (result.state === "unknown")
    throw Error(result.reason + "; state is unknown");
  return result;
}
