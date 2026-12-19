/** Build the GitHub CLI arguments for a complete, slurped page inventory. */
export function githubApiPaginationArgs(path: string): string[] {
  if (!path || /[\r\n\0]/.test(path) || path.startsWith("-"))
    throw Error("Invalid GitHub API pagination path");
  return ["api", "--paginate", "--slurp", path];
}

/** Reject malformed or missing page envelopes before interpreting absence. */
export function parseGitHubApiPages(response: string): unknown[][] {
  const pages: unknown = JSON.parse(response);
  if (
    !Array.isArray(pages) ||
    pages.length === 0 ||
    !pages.every(Array.isArray)
  )
    throw Error("Invalid GitHub API page inventory");
  return pages;
}
