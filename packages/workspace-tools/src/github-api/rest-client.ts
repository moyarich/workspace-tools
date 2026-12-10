import { githubRepositoryPath } from "./transport.js";
import { githubApiRequestHeaders } from "./request-headers.js";

export interface GitHubRestClientOptions {
  root: string;
  repository: string;
  token: string;
  request?: typeof fetch;
}

/** Bind asynchronous requests to one repository and API origin. */
export function createGitHubRestClient({
  root,
  repository,
  token,
  request = fetch,
}: GitHubRestClientOptions) {
  const base = new URL(root);
  if (
    !["http:", "https:"].includes(base.protocol) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  )
    throw Error("Invalid GitHub API root");
  const repositoryPath = githubRepositoryPath(repository);
  const prefix = base.href.replace(/\/+$/, "") + "/" + repositoryPath + "/";
  function endpoint(path: string, query?: Record<string, string>): URL {
    if (!path || path.startsWith("/") || /[\\?#\r\n\0]/.test(path))
      throw Error("Invalid GitHub API path");
    const url = new URL(prefix + path);
    if (!url.href.startsWith(prefix)) throw Error("Invalid GitHub API path");
    if (query) url.search = new URLSearchParams(query).toString();
    return url;
  }
  return {
    get(path: string, query?: Record<string, string>): Promise<Response> {
      const url = endpoint(path, query);
      return request(query ? url : url.href, {
        headers: githubApiRequestHeaders(token),
        redirect: "error",
      });
    },
    post(path: string, body: unknown): Promise<Response> {
      return request(endpoint(path).href, {
        method: "POST",
        headers: githubApiRequestHeaders(token, true),
        body: JSON.stringify(body),
        redirect: "error",
      });
    },
  };
}
