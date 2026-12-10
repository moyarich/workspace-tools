import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import {
  runWorkspacePrepareRelease,
  planWorkspacePrepareRelease,
} from "../../src/prepare-release/workspace-prepare-release-operation.js";
import { formatWorkspacePrepareReleaseResult } from "../../src/prepare-release/workspace-prepare-release-output.js";

test("returns a preparation result without printing or writing output artifacts", async () => {
  const root = mkdtempSync(join(tmpdir(), "prepare-result-"));
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "sample", version: "1.0.0" }),
    );
    const result = await runWorkspacePrepareRelease(
      {
        package: ".",
        versionMode: "package-json",
        versionBump: "patch",
        initialVersion: "0.1.0",
        exactVersion: "",
        changelogOutput: "file",
      },
      root,
    );
    expect(result.manifest.packages[0]).toMatchObject({
      name: "sample",
      version: "1.0.0",
    });
    expect(log).not.toHaveBeenCalled();
    expect(
      JSON.parse(formatWorkspacePrepareReleaseResult(result, "file")),
    ).toEqual(result.manifest);
    expect(
      JSON.parse(formatWorkspacePrepareReleaseResult(result, "json")),
    ).toEqual({ ...result.manifest, changelogs: [] });
    expect(formatWorkspacePrepareReleaseResult(result, "stdout")).toBe("");
  } finally {
    log.mockRestore();
    rmSync(root, { recursive: true, force: true });
  }
});

test("planning with write intent never mutates the workspace", async () => {
  const root = mkdtempSync(join(tmpdir(), "prepare-plan-"));
  try {
    const file = join(root, "package.json");
    const original = JSON.stringify({ name: "sample", version: "1.0.0" });
    writeFileSync(file, original);
    const plan = await planWorkspacePrepareRelease(
      {
        package: ".",
        versionMode: "exact",
        versionBump: "patch",
        initialVersion: "0.1.0",
        exactVersion: "2.0.0",
        changelogOutput: "file",
        write: true,
      },
      root,
    );
    expect(plan.manifest.packages[0].version).toBe("2.0.0");
    expect(plan.updates).toHaveLength(1);
    expect(readFileSync(file, "utf8")).toBe(original);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
