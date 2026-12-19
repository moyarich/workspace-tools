import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { selectChangedDraftPackages } from "../../src/prepare-release/release-package-selection.ts";

it("selects changed and unpublished packages but skips unchanged and release-metadata-only packages", () => {
  const root = mkdtempSync(join(tmpdir(), "draft-selection-"));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, stdio: "pipe" });
  const candidates = ["changed", "unchanged", "metadata", "unpublished"].map(
    (name) => ({ name: "@example/" + name, directory: "packages/" + name }),
  );
  try {
    git("init");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Release Test");
    for (const pkg of candidates) {
      const dir = join(root, pkg.directory);
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "package.json"),
        JSON.stringify({ name: pkg.name, version: "0.1.0" }),
      );
      writeFileSync(join(dir, "index.ts"), "export const value = 1;\n");
    }
    git("add", ".");
    git("commit", "-m", "initial");
    for (const pkg of candidates.slice(0, 3)) git("tag", pkg.name + "@0.1.0");
    writeFileSync(
      join(root, "packages/changed/index.ts"),
      "export const value = 2;\n",
    );
    writeFileSync(
      join(root, "packages/metadata/package.json"),
      JSON.stringify({ name: "@example/metadata", version: "0.1.1" }),
    );
    writeFileSync(join(root, "packages/metadata/CHANGELOG.md"), "notes\n");
    git("add", ".");
    git("commit", "-m", "change one package and release metadata");
    expect(selectChangedDraftPackages(root, candidates)).toEqual([
      candidates[0],
      candidates[3],
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
