import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function fixture(
  callback: (
    root: string,
    run: (script: string, overrides?: Record<string, string>) => void,
    read: (name: string) => string,
  ) => void,
) {
  const root = mkdtempSync(join(tmpdir(), "release-review-"));
  try {
    const dir = join(root, "release-preparation");
    mkdirSync(dir);
    const packages = [
      {
        name: "@scope/new",
        directory: "packages/new",
        currentVersion: "1.0.0",
        version: "1.1.0",
      },
      {
        name: "@scope/current",
        directory: "packages/current",
        currentVersion: "1.0.0",
        version: "1.0.0",
      },
    ];
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({ packages }));
    writeFileSync(
      join(dir, "report.json"),
      JSON.stringify({
        packages: [
          {
            ...packages[0],
            publishedVersion: "1.0.0",
            reason: "changed | reviewed",
          },
          { ...packages[1], publishedVersion: "1.0.0" },
        ],
        pending: ["@scope/current"],
        excludedPending: ["@scope/current"],
      }),
    );
    const env = {
      ...process.env,
      RUNNER_TEMP: root,
      GITHUB_STEP_SUMMARY: join(dir, "summary.md"),
      MODE: "auto",
      BUMP: "minor",
      BASE: "main",
      TARGET_BRANCH: "main",
      SELECTOR: "all",
      CHANGELOG: "true",
      CHANGELOG_FROM_GIT: "false",
      CHANGELOG_OUTPUT: "json",
      CHANGESETS_STATE: "",
      DRY_RUN: "true",
      GITHUB_SERVER_URL: "https://github.com",
      GITHUB_REPOSITORY: "owner/repo",
      GITHUB_RUN_ID: "123",
    };
    const run = (script: string, overrides: Record<string, string> = {}) => {
      execFileSync(
        process.execPath,
        [
          fileURLToPath(
            new URL("../../dist/bin/workspace-tools.mjs", import.meta.url),
          ),
          script,
        ],
        { cwd: root, env: { ...env, ...overrides }, stdio: "pipe" },
      );
    };
    callback(root, run, (name) => readFileSync(join(dir, name), "utf8"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe("package preparation review reporting", () => {
  it("selects only unpublished versions and preserves approval metadata", () => {
    fixture((_root, run, read) => {
      run("package-review-selection");
      expect(JSON.parse(read("review-selection.json"))).toEqual([
        {
          name: "@scope/new",
          directory: "packages/new",
          currentVersion: "1.0.0",
          version: "1.1.0",
        },
      ]);
      run("package-review-body");
      const body = read("pr-body.md");
      const match =
        /<!-- release-preparation:start -->\n```json\n([\s\S]*?)\n```\n<!-- release-preparation:end -->/.exec(
          body,
        );
      expect(match).not.toBeNull();
      expect(JSON.parse(match![1])).toEqual({
        schemaVersion: 1,
        packages: [{ name: "@scope/new", directory: "packages/new" }],
      });
      expect(body).toContain("changed &#124; reviewed");
      expect(body).toContain("Excluded by reviewed state");
      expect(body).toContain("### Changelog review");
      expect(body).not.toContain("### Release notes");
    });
  });
  it("rejects missing verified publication state", () => {
    fixture((root, run) => {
      writeFileSync(
        join(root, "release-preparation", "report.json"),
        JSON.stringify({ packages: [] }),
      );
      expect(() => run("package-review-selection")).toThrow();
    });
  });
  it("summarizes actual changes and converts structured notes without listing the tooling checkout", () => {
    fixture((root, run, read) => {
      const git = (...args: string[]) =>
        execFileSync("git", args, { cwd: root, stdio: "pipe" });
      git("init");
      git("config", "user.name", "Test");
      git("config", "user.email", "test@example.com");
      writeFileSync(join(root, ".gitignore"), "release-preparation/\n");
      writeFileSync(join(root, "package.json"), "{}\n");
      git("add", ".gitignore", "package.json");
      git("commit", "-m", "fixture");
      writeFileSync(join(root, "package.json"), '{"version":"1.1.0"}\n');
      writeFileSync(join(root, "CHANGELOG.md"), "Updated\n");
      mkdirSync(join(root, ".release-tools"));
      writeFileSync(join(root, ".release-tools", "tool.txt"), "tool");
      writeFileSync(
        join(root, "release-preparation", "release-notes.json"),
        JSON.stringify({
          changelogs: [{ name: "@scope/new", markdown: "Reviewed notes" }],
        }),
      );
      run("preparation-summary");
      const summary = read("summary.md");
      expect(summary).toContain("| Package manifests | 1 |");
      expect(summary).toContain("| Changelogs | 1 |");
      expect(summary).toContain("| All files | 2 |");
      expect(summary).not.toContain(".release-tools");
      expect(summary).toContain("Reviewed notes");
      expect(read("release-notes.md")).toBe("# @scope/new\n\nReviewed notes\n");
    });
  });
});
