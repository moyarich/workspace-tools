import { createGitCommand } from "../git/command.ts";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/**
 * Compile a workspace path glob into an anchored regular expression.
 * @param glob - Slash-separated pattern supporting *, **, and ?.
 * @returns A regular expression matching the entire relative path.
 * @remarks Other regular expression metacharacters are treated literally.
 */
export function globRegex(glob: string) {
  let pattern = "^";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") {
          i++;
          pattern += "(?:.*/)?";
        } else pattern += ".*";
      } else pattern += "[^/]*";
    } else if (c === "?") pattern += "[^/]";
    else
      pattern += new Set([
        ".",
        "+",
        "^",
        "$",
        "(",
        ")",
        "{",
        "}",
        "|",
        "[",
        "]",
        "\\",
      ]).has(c)
        ? "\\" + c
        : c;
  }
  return new RegExp(pattern + "$");
}

function workspaceMatcher(patterns: string[]) {
  const normalized = patterns.map((pattern) => {
    const exclude = pattern.startsWith("!");
    const value = (exclude ? pattern.slice(1) : pattern)
      .replace(/^\.\//, "")
      .replace(/\/$/, "");
    return { exclude, value };
  });
  const include = normalized
    .filter(({ exclude, value }) => !exclude && value)
    .map(({ value }) => globRegex(value));
  const exclude = normalized
    .filter((pattern) => pattern.exclude && pattern.value)
    .map(({ value }) => globRegex(value));
  return (directory: string) =>
    include.some((pattern) => pattern.test(directory)) &&
    !exclude.some((pattern) => pattern.test(directory));
}

/**
 * Discover Git-tracked workspace manifests with the shared workspace glob rules.
 * @param root - Repository root directory.
 * @param patterns - Declared inclusion and exclusion globs.
 * @returns Sorted absolute paths to tracked workspace manifests.
 */
export function trackedWorkspaceManifestFiles(
  root: string,
  patterns: string[],
): string[] {
  if (!patterns.length) return [];
  const matches = workspaceMatcher(patterns);
  const output = createGitCommand(
    root,
    false,
  )(["ls-files", "--cached", "-z", "--", ":(glob)**/package.json"]);
  return [...new Set(output.split("\0").filter(Boolean))]
    .filter((file) => {
      const directory = path.posix.dirname(file);
      return directory !== "." && matches(directory);
    })
    .map((file) => path.resolve(root, file))
    .sort();
}

/**
 * Discover declared workspace manifests from the working tree, including untracked files.
 * @param root - Repository root directory.
 * @param patterns - Inclusion globs and exclusion globs prefixed with !.
 * @returns Sorted absolute package.json paths; generated and dependency directories are skipped.
 */
export function workspaceManifestFiles(
  root: string,
  patterns: string[],
): string[] {
  if (!patterns.length) return [];
  const matches = workspaceMatcher(patterns);
  const result: string[] = [];
  function walk(directory: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (
        !entry.isDirectory() ||
        ["node_modules", ".git", ".publish", "dist"].includes(entry.name)
      )
        continue;
      const full = path.join(directory, entry.name);
      const relative = path.relative(root, full).split(path.sep).join("/");
      const file = path.join(full, "package.json");
      if (matches(relative) && existsSync(file)) result.push(file);
      walk(full);
    }
  }
  walk(path.resolve(root));
  return result.sort();
}

/**
 * Read workspace declarations from the root package.json.
 * @param root - Directory containing the root manifest.
 * @returns String patterns from array or object-form workspaces, or undefined when unavailable.
 * @throws SyntaxError when the root manifest contains invalid JSON.
 */
export function declaredWorkspacePatterns(root: string): string[] | undefined {
  const file = path.join(root, "package.json");
  if (!existsSync(file)) return undefined;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  const patterns = Array.isArray(manifest.workspaces)
    ? manifest.workspaces
    : manifest.workspaces?.packages;
  return Array.isArray(patterns)
    ? patterns.filter((p: unknown): p is string => typeof p === "string")
    : undefined;
}
