/** Pure workspace matching and publish dependency ordering. */
import { dependencyLevels } from "../dependency-graph.js";
export type Manifest = {
  name: string;
  version: string;
  private?: boolean;
  workspaces?: string[] | { packages: string[] };
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};
export type Field =
  "dependencies" | "optionalDependencies" | "peerDependencies";
export type Workspace = { directory: string; absolute: string; pkg: Manifest };
export type Dependency = {
  name: string;
  field: Field;
  original: string;
  resolved: string;
  version: string;
  publishDependency: boolean;
};
export type Change = { field: Field; name: string; from: string; to: string };
export type ResultPackage = {
  name: string;
  version: string;
  directory: string;
  private: boolean;
  publishable: boolean;
  dependencies: Dependency[];
  changes: Change[];
  manifest: Manifest;
  absolute: string;
};

export { globRegex } from "../discovery.js";

export function batchesFor(packages: ResultPackage[]) {
  const graph = new Map(
    packages.map((p) => [
      p.name,
      p.dependencies.filter((d) => d.publishDependency).map((d) => d.name),
    ]),
  );
  const levels = dependencyLevels(
    graph,
    (name) => "Workspace publish dependency cycle: " + name,
  );
  const waves: string[][] = [];
  for (const [name, level] of levels) (waves[level] ??= []).push(name);
  return waves.map((wave) => wave.sort());
}
