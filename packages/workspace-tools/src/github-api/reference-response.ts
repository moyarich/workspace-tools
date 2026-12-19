import { isFullGitSha } from "../git/reference.js";

export interface GitHubReferenceResponse {
  ref: string;
  sha: string;
  type?: "commit" | "tag";
}

/** Verify that an API response describes the exact requested Git reference. */
export function validateGitHubReferenceResponse(
  value: unknown,
  expectedRef: string,
  expectedType?: "commit" | "tag",
): GitHubReferenceResponse {
  const response = value as {
    ref?: unknown;
    object?: { sha?: unknown; type?: unknown };
  } | null;
  const sha = response?.object?.sha;
  const type = response?.object?.type;
  if (
    !expectedRef.startsWith("refs/") ||
    /[\r\n\0]/.test(expectedRef) ||
    response?.ref !== expectedRef ||
    !isFullGitSha(sha) ||
    (type !== undefined && type !== "commit" && type !== "tag") ||
    (expectedType !== undefined && type !== expectedType)
  )
    throw Error("Invalid GitHub reference response");
  return {
    ref: expectedRef,
    sha,
    ...(type === "commit" || type === "tag" ? { type } : {}),
  };
}
