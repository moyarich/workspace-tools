import { execFileSync } from "node:child_process";
import { executeGitHubApi } from "../github-api/transport.ts";

/** Injectable npm command runner for registry discovery. */
export type RegistryCommand = (
  command: string,
  args: string[],
  options: {
    cwd: string;
    encoding: "utf8";
    stdio: ["ignore", "pipe", "pipe"];
    env?: NodeJS.ProcessEnv;
  },
) => string;

/** Execute registry discovery commands with explicit credentials and bounded output. */
export const executeRegistryCommand: RegistryCommand = (
  command,
  args,
  options,
) => {
  if (command === "gh") return executeGitHubApi(args, options);
  if (command !== "npm") throw Error("Unsupported registry command");
  return execFileSync("npm", args, { ...options, maxBuffer: 64 * 1024 * 1024 });
};

/** Recognize structured npm not-found errors without treating arbitrary diagnostics as absence. */
export function npmRegistryErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object" || !("stdout" in error))
    return undefined;
  try {
    const response = JSON.parse(String(error.stdout));
    return typeof response?.error?.code === "string"
      ? response.error.code
      : undefined;
  } catch {
    return undefined;
  }
}
