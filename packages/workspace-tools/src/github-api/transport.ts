import { execFileSync } from "node:child_process";

export interface GitHubApiExecutionOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  input?: string;
  maxBuffer?: number;
}

function apiOptions(args: string[], options: GitHubApiExecutionOptions) {
  if (args[0] !== "api") throw Error("Expected a GitHub API command");
  return {
    ...(options.cwd !== undefined ? { cwd: options.cwd } : {}),
    ...(options.env !== undefined ? { env: options.env } : {}),
    ...(options.input !== undefined ? { input: options.input } : {}),
    stdio: [
      options.input === undefined ? "ignore" : "pipe",
      "pipe",
      "pipe",
    ] as ["ignore" | "pipe", "pipe", "pipe"],
    maxBuffer: options.maxBuffer ?? 64 * 1024 * 1024,
  };
}

/** Execute GitHub CLI API requests with bounded output and captured diagnostics. */
export function executeGitHubApi(
  args: string[],
  options: GitHubApiExecutionOptions = {},
): string {
  return execFileSync("gh", args, {
    encoding: "utf8",
    ...apiOptions(args, options),
  });
}

/** Retrieve binary API responses without text decoding. */
export function executeGitHubApiBinary(
  args: string[],
  options: GitHubApiExecutionOptions = {},
): Buffer {
  return execFileSync("gh", args, apiOptions(args, options));
}

/** Build a repository API root from a validated owner and repository name. */
export function githubRepositoryPath(repository: string): string {
  if (
    !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) ||
    repository.split("/").some((part) => part === "." || part === "..")
  )
    throw Error("Invalid GitHub repository");
  return "repos/" + repository;
}

/** Execute non-API GitHub CLI commands with inherited or explicitly scoped authentication. */
export function executeGitHubCommand(
  args: string[],
  options: Pick<GitHubApiExecutionOptions, "cwd" | "env" | "maxBuffer"> = {},
): string {
  if (!args.length || args[0] === "api")
    throw Error("Expected a non-API GitHub CLI command");
  return execFileSync("gh", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });
}
