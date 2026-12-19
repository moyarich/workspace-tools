import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { resolveRecoveryPackage } from "../../src/release-identity/recovery-package.js";

test("resolves current and historical package metadata and rejects traversal", () => {
  const root = mkdtempSync(join(tmpdir(), "recovery-package-"));
  try {
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
    git("init");
    mkdirSync(join(root, "packages", "core"), { recursive: true });
    const file = join(root, "packages", "core", "package.json");
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "root", version: "1.0.0" }),
    );
    writeFileSync(
      file,
      JSON.stringify({ name: "@test/core", version: "1.0.0" }),
    );
    git("add", ".");
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "commit",
      "-m",
      "fixture",
    );
    const commit = git("rev-parse", "HEAD");
    writeFileSync(
      file,
      JSON.stringify({ name: "@test/core", version: "2.0.0" }),
    );
    expect(resolveRecoveryPackage(root, "@test/core").version).toBe("2.0.0");
    expect(resolveRecoveryPackage(root, "packages/core", commit)).toMatchObject(
      {
        version: "1.0.0",
        directory: "packages/core",
        changelogPath: "packages/core/CHANGELOG.md",
      },
    );
    rmSync(join(root, "packages", "core"), { recursive: true });
    expect(resolveRecoveryPackage(root, "@test/core", commit)).toMatchObject({
      version: "1.0.0",
      directory: "packages/core",
    });
    expect(resolveRecoveryPackage(root, "packages/core", commit).version).toBe(
      "1.0.0",
    );
    expect(() => resolveRecoveryPackage(root, "@test/core")).toThrow(
      "Expected one package",
    );
    expect(resolveRecoveryPackage(root, ".").directory).toBe(".");
    expect(() => resolveRecoveryPackage(root, "../outside")).toThrow(
      "Invalid package selector",
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
