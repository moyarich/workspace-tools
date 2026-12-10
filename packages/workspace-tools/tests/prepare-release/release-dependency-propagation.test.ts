import { expect, test } from "vitest";
import { expandIncompatibleReleaseDependents } from "../../src/prepare-release/release-package-selection.js";
import type { WorkspaceManifest } from "../../src/workspace/workspace.js";

test("expands incompatible transitive dependencies and terminates on cycles", () => {
  const core: WorkspaceManifest & { name: string } = {
    name: "core",
    version: "1.0.0",
    dependencies: { consumer: "^1.0.0" },
  };
  const addon: WorkspaceManifest & { name: string } = {
    name: "addon",
    version: "1.0.0",
    peerDependencies: { core: "^1.0.0" },
  };
  const consumer: WorkspaceManifest & { name: string } = {
    name: "consumer",
    version: "1.0.0",
    dependencies: { addon: "^1.0.0" },
  };
  const compatible: WorkspaceManifest & { name: string } = {
    name: "compatible",
    version: "1.0.0",
    dependencies: { core: "*" },
  };
  const result = expandIncompatibleReleaseDependents(
    [consumer, addon, core, compatible],
    [core],
    (pkg) => pkg,
    (packages) =>
      packages.map((pkg) => ({
        name: pkg.name,
        version: "2.0.0",
        currentVersion: pkg.version,
      })),
    (pkg) => pkg.name,
  );
  expect(result.packages.map((pkg) => pkg.name)).toEqual([
    "core",
    "addon",
    "consumer",
  ]);
  expect(result.versions.size).toBe(3);
  expect(result.resolved.map((pkg) => pkg.currentVersion)).toEqual([
    "1.0.0",
    "1.0.0",
    "1.0.0",
  ]);
});

test("empty selection remains empty", () => {
  const pkg: WorkspaceManifest & { name: string } = {
    name: "core",
    version: "1.0.0",
  };
  expect(
    expandIncompatibleReleaseDependents(
      [pkg],
      [],
      (candidate) => candidate,
      () => [],
      (candidate) => candidate.name,
    ).packages,
  ).toEqual([]);
});
