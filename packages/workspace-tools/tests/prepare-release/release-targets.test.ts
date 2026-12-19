import { describe, expect, it } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  discoverReleaseTargets,
  prepareRepositoryRelease,
  resolveRepositoryVersion,
  resolveExtensionReleaseTarget,
} from "../../src/prepare-release/release-targets.ts";

describe("repository release targets", () => {
  it("resolves standalone extension identity and preserves caller tags", () => {
    const root = mkdtempSync(join(tmpdir(), "extension-target-"));
    try {
      mkdirSync(join(root, "extension"));
      writeFileSync(
        join(root, "extension/package.json"),
        JSON.stringify({
          name: "editor",
          version: "2.0.0",
          private: true,
          publisher: "example",
          engines: { vscode: "^1.90.0" },
        }),
      );
      expect(
        resolveExtensionReleaseTarget(
          root,
          "./extension",
          "vscode",
          "v",
          "packages/editor@2.0.0",
        ),
      ).toMatchObject({
        scope: "package",
        artifactType: "vscode",
        directory: "extension",
        name: "example.editor",
        tag: "packages/editor@2.0.0",
      });
      expect(
        resolveExtensionReleaseTarget(root, "extension", "browser").tag,
      ).toBe("v2.0.0");
      expect(() =>
        resolveExtensionReleaseTarget(root, "../extension", "browser"),
      ).toThrow("Invalid extension directory");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("discovers explicitly selected private extensions without making them npm targets", () => {
    const root = mkdtempSync(join(tmpdir(), "release-extensions-"));
    try {
      mkdirSync(join(root, "packages/editor"), { recursive: true });
      mkdirSync(join(root, "packages/browser"), { recursive: true });
      writeFileSync(
        join(root, "package.json"),
        JSON.stringify({
          name: "root",
          version: "1.0.0",
          private: true,
          workspaces: ["packages/*"],
        }),
      );
      writeFileSync(
        join(root, "packages/editor/package.json"),
        JSON.stringify({
          name: "editor",
          version: "2.0.0",
          private: true,
          publisher: "example",
          engines: { vscode: "^1.90.0" },
        }),
      );
      writeFileSync(
        join(root, "packages/browser/package.json"),
        JSON.stringify({ name: "browser", version: "3.0.0", private: true }),
      );
      expect(discoverReleaseTargets(root, true)).toHaveLength(1);
      expect(
        discoverReleaseTargets(root, true, [
          { directory: "packages/editor", artifactType: "vscode" },
          { directory: "packages/browser", artifactType: "browser" },
        ]).map((t) => [t.scope, t.artifactType, t.name, t.tag]),
      ).toEqual([
        ["repository", "none", "root", "v1.0.0"],
        ["package", "browser", "browser", "browser@3.0.0"],
        ["package", "vscode", "example.editor", "editor@2.0.0"],
      ]);
      expect(() =>
        discoverReleaseTargets(root, true, [
          { directory: "packages/browser", artifactType: "vscode" },
        ]),
      ).toThrow("Invalid VS Code");
      expect(() =>
        discoverReleaseTargets(root, true, [
          { directory: "editor", artifactType: "vscode" },
        ]),
      ).toThrow("canonical");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("uses published repository tags and retains advanced prepared versions", () => {
    const releases = [
      { tag_name: "v1.0.0", draft: false, prerelease: false },
      { tag_name: "v9.0.0", draft: true, prerelease: false },
      { tag_name: "lib@8.0.0", draft: false, prerelease: false },
    ];
    const options = {
      mode: "auto",
      bump: "minor",
      exact: "",
      initial: "0.1.0",
    };
    expect(resolveRepositoryVersion("1.0.0", releases, options)).toBe("1.1.0");
    expect(resolveRepositoryVersion("1.2.0", releases, options)).toBe("1.2.0");
    expect(() =>
      resolveRepositoryVersion("1.0.0", releases, {
        ...options,
        mode: "exact",
        exact: "1.0.0",
      }),
    ).toThrow();
  });

  it("keeps private repository versioning independent of npm eligibility", () => {
    const root = mkdtempSync(join(tmpdir(), "release-targets-"));
    try {
      mkdirSync(join(root, "packages/lib"), { recursive: true });
      writeFileSync(
        join(root, "package.json"),
        JSON.stringify({
          name: "root",
          private: true,
          version: "1.0.0",
          workspaces: ["packages/*"],
        }),
      );
      const child = join(root, "packages/lib/package.json");
      const original = JSON.stringify({ name: "lib", version: "2.0.0" });
      writeFileSync(child, original);
      writeFileSync(
        join(root, "package-lock.json"),
        JSON.stringify({
          version: "1.0.0",
          packages: {
            "": { version: "1.0.0" },
            "packages/lib": { version: "2.0.0" },
          },
        }),
      );
      writeFileSync(
        join(root, "CHANGELOG.md"),
        "# Changelog\n\n## [1.1.0]\n\n- Updated workflows\n",
      );
      expect(discoverReleaseTargets(root).map((t) => t.scope)).toEqual([
        "package",
      ]);
      expect(
        discoverReleaseTargets(root, true).map((t) => [
          t.scope,
          t.artifactType,
          t.tag,
        ]),
      ).toEqual([
        ["repository", "none", "v1.0.0"],
        ["package", "npm", "lib@2.0.0"],
      ]);
      expect(prepareRepositoryRelease(root, "1.1.0").changedFiles).toHaveLength(
        2,
      );
      expect(
        JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version,
      ).toBe("1.0.0");
      expect(prepareRepositoryRelease(root, "1.1.0", true).tag).toBe("v1.1.0");
      expect(
        JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"))
          .packages[""].version,
      ).toBe("1.1.0");
      expect(readFileSync(child, "utf8")).toBe(original);
      expect(() => prepareRepositoryRelease(root, "1.0.0")).toThrow();
      expect(() => prepareRepositoryRelease(root, "1.2.0")).toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
