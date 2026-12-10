import {
  executeGitHubApi,
  type GitHubApiExecutionOptions,
} from "./transport.js";

export type GitHubApiRequest = (
  args: string[],
  options?: GitHubApiExecutionOptions,
) => string;

/** Send JSON via stdin, keeping arbitrary payloads out of command arguments. */
export function requestGitHubJson(
  args: string[],
  fields?: object,
  request: GitHubApiRequest = executeGitHubApi,
): unknown {
  return JSON.parse(
    request(
      ["api", ...args, ...(fields === undefined ? [] : ["--input", "-"])],
      fields === undefined ? {} : { input: JSON.stringify(fields) },
    ),
  );
}
