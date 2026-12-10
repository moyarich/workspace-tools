import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { dependencyClosure, dependencyLevels } from "./dependency-graph.js";

interface LockEntry {
  name?: string;
}

interface BuildManifest {
  name: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

/**
 * Plan local prerequisite builds from the selected checkout's npm lockfile.
 * @param root - Checkout containing package-lock.json and workspace manifests.
 * @param selected - Workspace package name to build after its prerequisites.
 * @returns Dependency-first local package names, excluding the selected package.
 * @throws Error when the selected workspace is missing or the graph contains a cycle.
 */
export function planWorkspaceBuildDependencies(
  root: string,
  selected: string,
): string[] {
  const lock = JSON.parse(
    readFileSync(resolve(root, "package-lock.json"), "utf8"),
  ) as {
    packages?: Record<string, LockEntry>;
  };
  const workspaces = new Map<string, BuildManifest>();
  for (const [directory, entry] of Object.entries(lock.packages ?? {})) {
    if (!directory || directory.startsWith("node_modules/") || !entry.name)
      continue;
    const manifestPath = resolve(root, directory, "package.json");
    if (!existsSync(manifestPath)) continue;
    const manifest = JSON.parse(
      readFileSync(manifestPath, "utf8"),
    ) as BuildManifest;
    if (manifest.name === entry.name) workspaces.set(entry.name, manifest);
  }
  if (!workspaces.has(selected))
    throw Error("Selected workspace not found in lockfile: " + selected);
  const edges = new Map(
    [...workspaces].map(
      ([name, manifest]) =>
        [
          name,
          Object.keys({
            ...manifest.dependencies,
            ...manifest.devDependencies,
            ...manifest.optionalDependencies,
            ...manifest.peerDependencies,
          }).sort(),
        ] as const,
    ),
  );
  const closure = dependencyClosure([selected], (name) => edges.get(name));
  const levels = dependencyLevels(
    new Map([...closure].map((name) => [name, edges.get(name)!])),
    (name) => "Workspace dependency cycle involving " + name,
  );
  return [...levels.keys()].filter((name) => name !== selected);
}
