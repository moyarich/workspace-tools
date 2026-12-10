import {
  execFileSync,
  spawnSync,
  type ExecFileSyncOptions,
  type SpawnSyncOptionsWithStringEncoding,
} from "node:child_process";

export type GitCommand = (args: string[]) => string;

/** Bind Git execution to an optional checkout without invoking a shell. */
export function createGitCommand(
  root?: string,
  trim = true,
  stderr: "pipe" | "inherit" = "pipe",
): GitCommand {
  return (args) => {
    const output = execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", stderr],
      maxBuffer: 64 * 1024 * 1024,
    });
    return trim ? output.trim() : output;
  };
}

/** Execute a Git mutation with caller-selected output handling. */
export function executeGitMutation(
  args: string[],
  options: ExecFileSyncOptions = {},
): void {
  execFileSync("git", args, { maxBuffer: 64 * 1024 * 1024, ...options });
}

/** Inspect Git exit status without interpreting an unsuccessful lookup as a thrown exception. */
export function inspectGitCommand(
  args: string[],
  options: SpawnSyncOptionsWithStringEncoding,
) {
  return spawnSync("git", args, options);
}
