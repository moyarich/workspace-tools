/** Build authenticated GitHub REST headers without mutating caller credentials. */
export function githubApiRequestHeaders(
  token: string,
  jsonBody = false,
): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(jsonBody ? { "Content-Type": "application/json" } : {}),
  };
}
