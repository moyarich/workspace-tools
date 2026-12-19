import {
  existsSync,
  readFileSync,
  writeFileSync,
  rmSync,
  lstatSync,
  realpathSync,
} from "node:fs";
import { resolve, relative, isAbsolute, sep, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import type { ReleaseFileUpdate } from "./preparation-report-types.js";

/** Reject stale, duplicate or out-of-workspace updates before any write. */
export function validateReleaseFileUpdates(
  root: string,
  updates: ReleaseFileUpdate[],
): void {
  const canonicalRoot = realpathSync(root);
  const seen = new Set<string>();
  for (const update of updates) {
    const file = resolve(update.file);
    const parent = realpathSync(dirname(file));
    const canonical = resolve(
      parent,
      file.slice(dirname(file).length + (dirname(file).endsWith(sep) ? 0 : 1)),
    );
    const path = relative(canonicalRoot, canonical);
    if (
      !path ||
      path === ".." ||
      path.startsWith(".." + sep) ||
      isAbsolute(path)
    )
      throw new Error("Release update escapes workspace: " + update.file);
    if (seen.has(canonical))
      throw new Error("Duplicate release update: " + update.file);
    seen.add(canonical);
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (stat && !stat.isFile())
      throw new Error("Release update is not a regular file: " + file);
    const current = stat ? readFileSync(file, "utf8") : null;
    if (current !== update.original)
      throw new Error("Stale release update: " + file);
  }
}

/** Apply release file updates and restore original files if lockfile regeneration fails. */
export function applyReleaseFileUpdates(
  root: string,
  updates: ReleaseFileUpdate[],
  regenerateLockfile: (root: string) => void = regenerateReleaseLockfile,
): void {
  validateReleaseFileUpdates(root, updates);
  const lock = resolve(root, "package-lock.json");
  const lockStat = lstatSync(lock, { throwIfNoEntry: false });
  if (lockStat && !lockStat.isFile())
    throw new Error("Lockfile is not a regular file: " + lock);
  const originals = new Map(
    updates.map(({ file }) => [
      file,
      existsSync(file) ? readFileSync(file) : null,
    ]),
  );
  const originalLock = existsSync(lock) ? readFileSync(lock) : null;
  try {
    for (const { file, content } of updates) writeFileSync(file, content);
    if (
      updates.some(
        ({ file }) =>
          file.endsWith("/package.json") || file.endsWith("\\package.json"),
      )
    )
      regenerateLockfile(root);
  } catch (error) {
    for (const [file, content] of originals) {
      if (content === null) rmSync(file, { force: true });
      else writeFileSync(file, content);
    }
    if (originalLock !== null) writeFileSync(lock, originalLock);
    else rmSync(lock, { force: true });
    throw error;
  }
}

/** Regenerate the workspace lockfile without lifecycle scripts. */
export function regenerateReleaseLockfile(root: string): void {
  execFileSync(
    "npm",
    [
      "install",
      "--package-lock-only",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
    ],
    { cwd: root, stdio: ["ignore", "pipe", "inherit"] },
  );
}
