import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  copyFiles,
  type CopyOptions,
} from "../../src/copy-files-to-another-repository/index";
const subprocess = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", () => ({ execFileSync: subprocess }));
let root: string;
let options: CopyOptions;
let changed: boolean;
let remoteBranch: boolean;
let openPr: string;
let matchingPrs: string;
let deletedOnBase: string;
let pendingPaths: string;
let stagedFiles: Record<string, string | undefined>;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "copy-runtime-test-"));
  const source = join(root, "source");
  mkdirSync(source);
  writeFileSync(join(source, "workflow.yml"), "name: example\n");
  options = {
    sourceRepository: "example/source",
    sourceRef: "main",
    sourceDirectory: source,
    repository: "example/destination",
    branch: "main",
    token: "test-token",
    dryRun: false,
    message: "Sync workflows",
    mode: "pull-request",
  };
  changed = true;
  remoteBranch = false;
  openPr = "{}";
  matchingPrs = "[]";
  deletedOnBase = "";
  pendingPaths = "workflow.yml\0";
  stagedFiles = {};
  subprocess.mockReset();
  subprocess.mockImplementation(
    (command: string, args: string[], config: { cwd?: string } = {}) => {
      if (command === "git") {
        if (args.includes("clone"))
          mkdirSync(args.at(-1)!, { recursive: true });
        if (args.includes("ls-remote"))
          return remoteBranch ? "abc refs/heads/existing\n" : "";
        if (args.includes("merge-base") || args.includes("rev-parse"))
          return "base\n";
        if (args[0] === "add" && config.cwd) {
          for (const file of [
            "workflow.yml",
            ".github/workflows/prepare-release-pr.yml",
          ]) {
            const target = join(config.cwd, file);
            stagedFiles[file] = existsSync(target)
              ? readFileSync(target, "utf8")
              : undefined;
          }
        }
        if (args.includes("--diff-filter=D")) return deletedOnBase;
        if (args.includes("--name-only") && args.includes("-z"))
          return pendingPaths;
        if (args.includes("--name-only"))
          return changed ? "workflow.yml\n" : "";
        if (args.includes("--stat")) return "workflow.yml | 1 +\n";
        return "";
      }
      if (command === "gh" && args[1] === "list")
        return args.includes("--head") ? openPr : matchingPrs;
      if (command === "gh" && args[1] === "create")
        return "https://github.com/example/destination/pull/1\n";
      throw new Error("Unexpected subprocess: " + command);
    },
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});
const calls = (command: string) =>
  subprocess.mock.calls
    .filter(([file]) => file === command)
    .map(([, args]) => args as string[]);
const pushes = () => calls("git").filter((args) => args.includes("push"));
describe("copy action publication modes", () => {
  it("reuses a matching open PR on a previously suffixed branch", () => {
    matchingPrs = JSON.stringify([
      {
        number: 10,
        url: "https://github.com/example/destination/pull/10",
        title: "Sync workflows",
        headRefName: "automation/copy-workflows-old-1234",
        body: "Synchronize prepared files from example/source at main.",
      },
      {
        number: 11,
        url: "https://github.com/example/destination/pull/11",
        title: "Unrelated",
        headRefName: "automation/copy-workflows-other",
        body: "Synchronize prepared files from other/source at main.",
      },
    ]);
    remoteBranch = true;
    const result = copyFiles(options);
    expect(result.pullRequestUrl).toBe(
      "https://github.com/example/destination/pull/10",
    );
    expect(result.pullRequestStatus).toBe("existing");
    expect(pushes()[0]).toContain(
      "--force-with-lease=refs/heads/automation/copy-workflows-old-1234:abc",
    );
    expect(calls("gh").some((args) => args[1] === "create")).toBe(false);
  });
  it("preserves base deletions while replaying other unselected pending changes", () => {
    remoteBranch = true;
    openPr = JSON.stringify({
      url: "https://github.com/example/destination/pull/4",
      title: "Sync workflows",
    });
    deletedOnBase = ".github/workflows/prepare-release-pr.yml\0";
    pendingPaths =
      ".github/workflows/prepare-release-pr.yml\0notes.md\0workflow.yml\0";

    copyFiles(options);

    const patches = calls("git").filter((args) =>
      args.some((arg) => arg.startsWith("--output=")),
    );
    expect(patches).toHaveLength(1);
    expect(patches[0]).toContain(":(literal)notes.md");
    expect(patches[0]).not.toContain(
      ":(literal).github/workflows/prepare-release-pr.yml",
    );
    expect(patches[0]).not.toContain(":(literal)workflow.yml");
    expect(
      stagedFiles[".github/workflows/prepare-release-pr.yml"],
    ).toBeUndefined();
    expect(pushes()).toHaveLength(1);
  });

  it("restores a selected file deleted from main using the latest source", () => {
    remoteBranch = true;
    openPr = JSON.stringify({
      url: "https://github.com/example/destination/pull/4",
      title: "Sync workflows",
    });
    deletedOnBase = "workflow.yml\0";
    pendingPaths = "workflow.yml\0";
    writeFileSync(
      join(options.sourceDirectory, "workflow.yml"),
      "name: latest upstream\n",
    );

    const result = copyFiles(options);

    expect(stagedFiles["workflow.yml"]).toBe("name: latest upstream\n");
    expect(calls("git").some((args) => args.includes("apply"))).toBe(false);
    expect(result.pullRequestStatus).toBe("existing");
    expect(pushes()).toHaveLength(1);
  });

  it("restores a selected file deleted from main in direct update mode", () => {
    options.mode = "update-branch";
    writeFileSync(
      join(options.sourceDirectory, "workflow.yml"),
      "name: replacement\n",
    );

    copyFiles(options);

    expect(stagedFiles["workflow.yml"]).toBe("name: replacement\n");
    expect(pushes()[0]).toContain("HEAD:main");
  });

  it("updates an existing PR branch without creating a second PR", () => {
    remoteBranch = true;
    openPr = JSON.stringify({
      url: "https://github.com/example/destination/pull/4",
      title: "Sync workflows",
    });
    expect(copyFiles(options).pullRequestUrl).toBe(
      "https://github.com/example/destination/pull/4",
    );
    expect(pushes()).toHaveLength(1);
    expect(calls("gh").some((args) => args[1] === "create")).toBe(false);
  });
});
