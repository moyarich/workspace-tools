import { readFileSync } from "node:fs";
import { resolve, relative, join } from "node:path";
import process from "node:process";
import { validateManifest } from "./manifest-rules.js";
import type { Store } from "./manifest-rules.js";
export type { Store } from "./manifest-rules.js";
/**
 * Resolve a directory relative to the current working directory.
 *
 * @param value - Relative or absolute directory path.
 * @returns Absolute path within the current workspace (lexical containment).
 * @throws Error when the resolved path is outside the workspace.
 */
export function safeBrowserDirectory(value: string) {
  const root = process.cwd();
  const absolute = resolve(root, value);
  const rel = relative(root, absolute);
  if (
    rel === ".." ||
    rel.startsWith("../") ||
    rel.startsWith("..\\") ||
    rel.startsWith("/")
  )
    throw new Error("Directory must be inside the workspace");
  return absolute;
}
/**
 * Read and validate a browser extension manifest for the selected store.
 *
 * @param directory - Extension directory containing manifest.json.
 * @param registry - Target browser extension store.
 * @param firefoxId - Optional Firefox extension identifier.
 * @returns Validated manifest information with the absolute directory path.
 * @throws Error when the directory, manifest, or store-specific metadata is invalid.
 */
export function validateBrowserManifest(
  directory: string,
  registry: Store,
  firefoxId = "",
) {
  const dir = safeBrowserDirectory(directory);
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  return { dir, ...validateManifest(manifest, registry, firefoxId) };
}
