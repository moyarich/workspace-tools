import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  dependencyClosure,
  dependencyLevels,
} from "../workspace/dependency-graph.ts";
import {
  publishDependencyNames,
  type WorkspaceManifest,
} from "../workspace/workspace.ts";

export interface PublishCandidate {
  name: string;
  directory: string;
}

export function planBulkPublish<T extends PublishCandidate>(
  root: string,
  packages: T[],
  selector: string,
): T[][] {
  const byName = new Map(packages.map((pkg) => [pkg.name, pkg]));
  const target =
    byName.get(selector) ??
    packages.find(({ directory }) => directory === selector);
  const roots = selector === "all" ? packages : target ? [target] : [];
  if (selector === "all" && !packages.length) return [];
  if (!roots.length)
    throw Error("Unknown publishable package selector: " + selector);
  const graph = new Map<string, string[]>();
  const selected = dependencyClosure(
    roots.map(({ name }) => name),
    (name) => {
      const pkg = byName.get(name);
      if (!pkg) return;
      const manifest = JSON.parse(
        readFileSync(resolve(root, pkg.directory, "package.json"), "utf8"),
      ) as WorkspaceManifest;
      const local = publishDependencyNames(manifest);
      graph.set(name, local);
      return local;
    },
  );
  const levels = dependencyLevels(
    graph,
    (name) => "Workspace dependency cycle involving " + name,
  );
  const stages: T[][] = Array.from(
    { length: Math.max(...levels.values()) + 1 },
    () => [],
  );
  for (const name of selected)
    stages[levels.get(name)!].push(byName.get(name)!);
  return stages.map((stage) =>
    stage.sort((a, b) => a.name.localeCompare(b.name)),
  );
}
