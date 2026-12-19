import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { planWorkspaceBuildDependencies } from "../../src/workspace/plan-workspace-build-dependencies";

test("plans local build prerequisites from the canonical checkout", () => {
  const root = mkdtempSync(join(tmpdir(), "workspace-build-plan-"));
  try {
    const packages = {
      app: {
        name: "app",
        devDependencies: { adapter: "*" },
        dependencies: { external: "*" },
      },
      adapter: { name: "adapter", peerDependencies: { core: "*" } },
      core: { name: "core" },
      unrelated: { name: "unrelated" },
    };
    for (const [name, manifest] of Object.entries(packages)) {
      mkdirSync(join(root, name));
      writeFileSync(join(root, name, "package.json"), JSON.stringify(manifest));
    }
    writeFileSync(
      join(root, "package-lock.json"),
      JSON.stringify({
        packages: Object.fromEntries(
          Object.keys(packages).map((name) => [name, { name }]),
        ),
      }),
    );
    expect(planWorkspaceBuildDependencies(root, "app")).toEqual([
      "core",
      "adapter",
    ]);
    expect(planWorkspaceBuildDependencies(root, "core")).toEqual([]);
    expect(() => planWorkspaceBuildDependencies(root, "missing")).toThrow(
      "not found in lockfile",
    );
    writeFileSync(
      join(root, "core", "package.json"),
      JSON.stringify({ name: "core", optionalDependencies: { app: "*" } }),
    );
    expect(() => planWorkspaceBuildDependencies(root, "app")).toThrow(
      "Workspace dependency cycle",
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
