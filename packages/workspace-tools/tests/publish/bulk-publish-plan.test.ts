import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { planBulkPublish } from "../../src/publish/bulk-publish-plan.ts";

test("a selected package plans its runtime and optional prerequisites only", () => {
  const root = mkdtempSync(join(tmpdir(), "bulk-publish-plan-"));
  function add(name: string, manifest = {}) {
    mkdirSync(join(root, name), { recursive: true });
    writeFileSync(
      join(root, name, "package.json"),
      JSON.stringify({ name, ...manifest }),
    );
    return { name, directory: name, label: name.toUpperCase() };
  }
  try {
    const app = add("app", {
      dependencies: { adapter: "^1.0.0" },
      optionalDependencies: { core: "^1.0.0", external: "^1.0.0" },
      peerDependencies: { peer: "^1.0.0" },
    });
    const adapter = add("adapter", { dependencies: { core: "^1.0.0" } });
    const core = add("core");
    const peer = { name: "peer", directory: "unread", label: "PEER" };
    const inputs = [peer, app, adapter, core];

    expect(planBulkPublish(root, inputs, "app")).toEqual([
      [core],
      [adapter],
      [app],
    ]);
    expect(() => planBulkPublish(root, inputs, "unknown")).toThrow(
      "Unknown publishable package selector",
    );

    add("core", { dependencies: { app: "^1.0.0" } });
    expect(() => planBulkPublish(root, inputs, "app")).toThrow(
      "Workspace dependency cycle",
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
