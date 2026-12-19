import { afterEach, expect, test, vi } from "vitest";
import { assertInteractive } from "../../src/cli/prompts/index.js";
import { packageChoices } from "../../src/cli/prompts/selection.js";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

afterEach(() => vi.unstubAllEnvs());

test("interactive prompts reject CI", () => {
  vi.stubEnv("CI", "true");
  expect(assertInteractive).toThrow("requires a TTY");
});

test("package choices include the root and declared workspace packages", () => {
  const root = mkdtempSync(join(tmpdir(), "workspace-prompts-"));
  try {
    mkdirSync(join(root, "packages/example"), { recursive: true });
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ workspaces: ["packages/*"] }),
    );
    writeFileSync(
      join(root, "packages/example/package.json"),
      JSON.stringify({ name: "example" }),
    );
    expect(packageChoices(root)).toEqual([
      { name: "Root package (.)", value: "." },
      { name: "example (packages/example)", value: "packages/example" },
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
