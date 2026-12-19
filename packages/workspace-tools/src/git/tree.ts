import { isFullGitSha } from "./reference.js";

export interface GitTreeEntry {
  mode: string;
  type: string;
  path: string;
  sha?: string;
}

/** Identify regular tracked files, excluding symlinks and submodules. */
export function isRegularGitBlob(entry: GitTreeEntry): boolean {
  return entry.type === "blob" && /^100(?:644|755)$/.test(entry.mode);
}

/** Parse NUL-delimited Git tree records without trimming filenames. */
export function parseGitTree(raw: string): GitTreeEntry[] {
  if (!raw) return [];
  if (!raw.endsWith("\0")) throw Error("Incomplete Git tree inventory");
  const entries = raw
    .slice(0, -1)
    .split("\0")
    .map((record) => {
      const tab = record.indexOf("\t");
      const metadata = /^([0-7]{6}) (blob|tree|commit) ([a-f0-9]{40})$/i.exec(
        record.slice(0, tab),
      );
      const path = record.slice(tab + 1);
      if (tab < 0 || !metadata || !path) throw Error("Invalid Git tree entry");
      return {
        mode: metadata[1]!,
        type: metadata[2]!,
        sha: metadata[3]!,
        path,
      };
    });
  if (new Set(entries.map(({ path }) => path)).size !== entries.length)
    throw Error("Duplicate Git tree path");
  return entries;
}

/** Validate the remote tree envelope and entries before package discovery. */
export function parseRemoteGitTree(raw: string): GitTreeEntry[] {
  const tree = JSON.parse(raw);
  if (tree?.truncated !== false || !Array.isArray(tree.tree))
    throw Error("Repository tree is truncated or unverifiable");
  const entries: GitTreeEntry[] = tree.tree.map((entry: unknown) => {
    if (!entry || typeof entry !== "object")
      throw Error("Invalid remote Git tree entry");
    const value = entry as Partial<GitTreeEntry>;
    if (
      typeof value.mode !== "string" ||
      !/^[0-7]{6}$/.test(value.mode) ||
      typeof value.type !== "string" ||
      !["blob", "tree", "commit"].includes(value.type) ||
      typeof value.path !== "string" ||
      !value.path ||
      value.path.includes("\0") ||
      (value.sha !== undefined && !isFullGitSha(value.sha))
    )
      throw Error("Invalid remote Git tree entry");
    return {
      mode: value.mode,
      type: value.type,
      path: value.path,
      ...(value.sha !== undefined ? { sha: value.sha } : {}),
    };
  });
  if (new Set(entries.map(({ path }) => path)).size !== entries.length)
    throw Error("Duplicate remote Git tree path");
  return entries;
}
