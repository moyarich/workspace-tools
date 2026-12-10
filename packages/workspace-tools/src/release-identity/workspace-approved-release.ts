import { readFileSync } from "node:fs";
import { resolve, relative, sep } from "node:path";
import { dependencyLevels } from "../workspace/dependency-graph.ts";
import { releaseIdentity } from "./release-identity.ts";
import { publishDependencyNames } from "../workspace/workspace.ts";

interface ApprovedPackage {
  name: string;
  directory: string;
  version: string;
}
interface Manifest {
  schemaVersion: number;
  packages: ApprovedPackage[];
}
interface PlannedPackage extends ApprovedPackage {
  tag: string;
  dependencies: string[];
  stage: number;
}
const fail = (message: string): never => {
  throw new Error(message);
};
const exactVersion = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const safeDirectory = /^(?:packages\/)?[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/;

/**
 * Validate an approved workspace release manifest against the checked-out
 * merged commit and return publish stages in dependency order.
 *
 * This planner never publishes, tags, or mutates files.
 */
export function planApprovedRelease(
  root: string,
  manifest: Manifest,
): { packages: PlannedPackage[]; stages: PlannedPackage[][] } {
  if (
    manifest.schemaVersion !== 1 ||
    !Array.isArray(manifest.packages) ||
    manifest.packages.length === 0
  ) {
    fail("Expected a nonempty schemaVersion 1 release manifest");
  }
  const selected = new Map<string, PlannedPackage>();
  for (const item of manifest.packages) {
    if (
      !item ||
      typeof item.name !== "string" ||
      typeof item.directory !== "string" ||
      typeof item.version !== "string" ||
      !safeDirectory.test(item.directory) ||
      item.directory.split("/").some((part) => part === "." || part === "..") ||
      !exactVersion.test(item.version)
    ) {
      fail("Invalid release manifest package");
    }
    if (selected.has(item.name))
      fail("Duplicate release package: " + item.name);
    const file = resolve(root, item.directory, "package.json");
    if (relative(root, file).startsWith(".." + sep))
      fail("Package path escapes workspace");
    const actual = JSON.parse(readFileSync(file, "utf8"));
    if (
      actual.name !== item.name ||
      actual.version !== item.version ||
      actual.private === true
    ) {
      fail("Approved release manifest differs from package.json: " + item.name);
    }
    selected.set(item.name, {
      ...item,
      tag: releaseIdentity({ directory: item.directory, manifest: actual })
        .tagName,
      dependencies: publishDependencyNames(actual),
      stage: -1,
    });
  }
  const levels = dependencyLevels(
    new Map([...selected].map(([name, pkg]) => [name, pkg.dependencies])),
    (name) => "Circular workspace release dependency: " + name,
  );
  for (const pkg of selected.values()) {
    pkg.stage = levels.get(pkg.name)!;
    pkg.dependencies = pkg.dependencies.filter((name) => selected.has(name));
  }
  const packages = [...selected.values()].sort(
    (a, b) => a.stage - b.stage || a.name.localeCompare(b.name),
  );
  const stages = Array.from(
    { length: Math.max(...packages.map((pkg) => pkg.stage)) + 1 },
    (_, stage) => packages.filter((pkg) => pkg.stage === stage),
  );
  return { packages, stages };
}
