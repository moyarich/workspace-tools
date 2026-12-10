import { createGitCommand } from "../git/command.ts";
import { readFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import {
  declaredWorkspacePatterns,
  workspaceManifestFiles,
} from "./discovery.ts";
import { dependencyClosure, dependencyLevels } from "./dependency-graph.ts";

/** Dependency declarations relevant to release impact and workspace connectivity. */
export const workspaceDependencyFields = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
] as const;

/** Collect unique names across all workspace dependency declarations. */
export function workspaceDependencyNames(
  manifest: WorkspaceManifest,
): string[] {
  return [
    ...new Set(
      workspaceDependencyFields.flatMap((field) =>
        Object.keys(manifest[field] ?? {}),
      ),
    ),
  ];
}

/**
 * Package manifest fields used by workspace discovery and publication planning.
 */
export interface WorkspaceManifest {
  name?: string;
  version?: string;
  private?: boolean;
  workspaces?: string[] | { packages?: string[] };
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  publishConfig?: { registry?: string };
  files?: string[];
}

/**
 * Discovered package with a validated name and version, its manifest path, and workspace-relative directory.
 */
export interface WorkspacePackage {
  directory: string;
  file: string;
  manifest: WorkspaceManifest & { name: string; version: string };
}

/**
 * Read the declared workspace glob patterns.
 * @param root - Workspace root directory.
 * @returns Patterns, or an empty array when no declaration exists.
 */
export function workspacePatterns(root: string): string[] {
  return declaredWorkspacePatterns(root) ?? [];
}

/**
 * Discover packages with string names and versions from declared workspace directories.
 * @param root - Workspace root directory.
 * @returns Validly identified packages in manifest-path order.
 * @throws Error when a discovered manifest cannot be read or parsed.
 */
export function workspacePackages(root: string): WorkspacePackage[] {
  return workspaceManifestFiles(root, workspacePatterns(root))
    .map((file) => {
      const directory = relative(root, dirname(file)).split(sep).join("/");
      const manifest = JSON.parse(
        readFileSync(file, "utf8"),
      ) as WorkspaceManifest;
      return { directory, file, manifest };
    })
    .filter(
      (pkg): pkg is WorkspacePackage =>
        typeof pkg.manifest.name === "string" &&
        typeof pkg.manifest.version === "string",
    );
}

/**
 * Resolve a package selector against the workspace.
 * @param root - Workspace root directory.
 * @param selector - Package name, relative directory, directory basename, or . for the root package.
 * @returns The first matching package with its manifest.
 * @throws Error for an invalid selector, missing package, or invalid root identity.
 */
export function packageInfo(root: string, selector: string): WorkspacePackage {
  const normalized = selector?.replace(/^\.\//, "");

  if (normalized === "." || normalized === "") {
    const file = resolve(root, "package.json");
    const manifest = JSON.parse(
      readFileSync(file, "utf8"),
    ) as WorkspaceManifest;

    if (
      typeof manifest.name !== "string" ||
      typeof manifest.version !== "string"
    ) {
      throw new Error("Root package.json must define name and version.");
    }

    return {
      directory: ".",
      file,
      manifest: manifest as WorkspaceManifest & {
        name: string;
        version: string;
      },
    };
  }

  if (
    normalized === ".." ||
    normalized.startsWith("../") ||
    normalized.includes("/../") ||
    normalized.endsWith("/..")
  ) {
    throw new Error(
      `Package selector must identify a workspace package: ${selector}`,
    );
  }

  const pkg = workspacePackages(root).find(
    ({ directory, manifest }) =>
      normalized === directory ||
      normalized === directory.split("/").at(-1) ||
      normalized === manifest.name,
  );

  if (!pkg) throw new Error(`Package not found: ${selector}`);
  return pkg;
}

/**
 * Resolve the Git working tree root for the current process.
 * @returns Absolute repository root reported by git rev-parse.
 * @throws Error outside a Git checkout or when Git fails.
 */
export function repositoryRoot(): string {
  return createGitCommand()(["rev-parse", "--show-toplevel"]);
}

/**
 * Collect unique runtime and optional dependency names for publication ordering.
 * @param manifest - Package manifest to inspect.
 * @returns Dependency names; development and peer dependencies are excluded.
 */
export function publishDependencyNames(manifest: WorkspaceManifest): string[] {
  return [
    ...new Set([
      ...Object.keys(manifest.dependencies ?? {}),
      ...Object.keys(manifest.optionalDependencies ?? {}),
    ]),
  ];
}

/**
 * Find direct publish dependencies that are also declared workspace packages.
 * @param root - Workspace root directory.
 * @param pkg - Package whose dependencies are inspected.
 * @returns Matching local packages; external dependencies are omitted.
 */
export function workspaceDependencies(
  root: string,
  pkg: WorkspacePackage,
): WorkspacePackage[] {
  const byName = new Map(
    workspacePackages(root).map((item) => [item.manifest.name, item]),
  );
  return publishDependencyNames(pkg.manifest)
    .map((name) => byName.get(name))
    .filter((pkg): pkg is WorkspacePackage => pkg !== undefined);
}

/**
 * Resolve a package and its transitive local publish dependencies in dependency-first order.
 * @param root - Workspace root directory.
 * @param pkg - Requested package.
 * @returns Ordered packages, including the requested package.
 * @throws Error when a circular local dependency is detected.
 */
export function workspacePublishOrder(
  root: string,
  pkg: WorkspacePackage,
): WorkspacePackage[] {
  const byName = new Map(
    workspacePackages(root).map((item) => [item.manifest.name, item]),
  );
  byName.set(pkg.manifest.name, pkg);
  const graph = new Map(
    [...byName].map(([name, item]) => [
      name,
      publishDependencyNames(item.manifest),
    ]),
  );
  const selected = dependencyClosure([pkg.manifest.name], (name) =>
    graph.get(name),
  );
  const levels = dependencyLevels(
    new Map([...selected].map((name) => [name, graph.get(name)!])),
    (name) => `Circular workspace dependency involving ${name}.`,
  );
  return [...levels.keys()].map((name) => byName.get(name)!);
}
