import { posix } from "node:path";
import type { WorkspaceManifest } from "../workspace/workspace.js";

export interface RecoveryManifestRecord {
  manifestPath: string;
  manifest: WorkspaceManifest;
}

/** Identify repository-relative manifests without traversing dependencies. */
export function isRecoveryManifestPath(path: string): boolean {
  return (
    !posix.isAbsolute(path) &&
    !/[\\\r\n\0]/.test(path) &&
    posix.basename(path) === "package.json" &&
    path
      .split("/")
      .every(
        (part) =>
          part !== ".." &&
          part !== "." &&
          part !== "" &&
          part !== "node_modules",
      )
  );
}

/** Prefer a directory match; otherwise require exactly one manifest name match. */
export function selectRecoveryManifest(
  selector: string,
  paths: readonly string[],
  read: (path: string) => RecoveryManifestRecord,
): RecoveryManifestRecord {
  if (
    !selector ||
    posix.isAbsolute(selector) ||
    /[\\\r\n\0]/.test(selector) ||
    selector.split("/").includes("..")
  )
    throw Error("Invalid package selector: " + selector);
  const candidates = [...new Set(paths.filter(isRecoveryManifestPath))];
  const direct = posix.join(selector, "package.json");
  if (candidates.includes(direct)) return read(direct);
  const matches = candidates
    .map(read)
    .filter(({ manifest }) => manifest.name === selector);
  if (matches.length !== 1)
    throw Error("Expected one package matching selector: " + selector);
  return matches[0]!;
}
