import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { applyReleaseFileUpdates } from "../../src/prepare-release/release-file-updates.js";

test("restores existing and removes newly created files when lockfile regeneration fails", () => {
  const root = mkdtempSync(join(tmpdir(), "release-updates-"));
  try {
    const manifest = join(root, "package.json");
    const lock = join(root, "package-lock.json");
    const changelog = join(root, "CHANGELOG.md");
    writeFileSync(manifest, "original");
    writeFileSync(lock, "");
    expect(() =>
      applyReleaseFileUpdates(
        root,
        [
          { file: manifest, content: "updated", original: "original" },
          { file: changelog, content: "new", original: null },
        ],
        () => {
          writeFileSync(lock, "changed");
          throw new Error("npm failed");
        },
      ),
    ).toThrow("npm failed");
    expect(readFileSync(manifest, "utf8")).toBe("original");
    expect(readFileSync(lock, "utf8")).toBe("");
    expect(existsSync(changelog)).toBe(false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("rejects stale and duplicate updates before mutation", () => {
  const root = mkdtempSync(join(tmpdir(), "release-integrity-"));
  try {
    const file = join(root, "package.json");
    writeFileSync(file, "current");
    const update = { file, content: "updated", original: "current" };
    expect(() =>
      applyReleaseFileUpdates(root, [{ ...update, original: "old" }]),
    ).toThrow("Stale release update");
    expect(() => applyReleaseFileUpdates(root, [update, update])).toThrow(
      "Duplicate release update",
    );
    expect(readFileSync(file, "utf8")).toBe("current");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
