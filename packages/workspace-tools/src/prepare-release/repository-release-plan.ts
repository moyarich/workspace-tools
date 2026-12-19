import { packageInfo } from "../workspace/workspace.ts";
import {
  prepareRepositoryRelease,
  resolveRepositoryVersion,
} from "./release-targets.ts";

/** Prepare or verify a repository release using a previously retrieved GitHub release list. */
export function planRepositoryRelease(
  root: string,
  releases: Parameters<typeof resolveRepositoryVersion>[1],
  options: Parameters<typeof resolveRepositoryVersion>[2],
  write = false,
) {
  const manifest = packageInfo(root, ".").manifest;
  if (manifest.private !== true)
    throw Error("Expected a private repository manifest");
  const version = resolveRepositoryVersion(manifest.version, releases, options);
  return prepareRepositoryRelease(root, version, write);
}
