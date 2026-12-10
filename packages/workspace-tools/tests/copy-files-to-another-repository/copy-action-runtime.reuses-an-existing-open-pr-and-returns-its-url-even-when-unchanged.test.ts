import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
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
let stale: boolean;
let pending: boolean;
let remoteBranch: boolean;
let openPr: string;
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
  stale = false;
  pending = false;
  remoteBranch = false;
  openPr = "{}";
  subprocess.mockReset();
  subprocess.mockImplementation((command: string, args: string[]) => {
    if (command === "git") {
      if (args.includes("clone")) mkdirSync(args.at(-1)!, { recursive: true });
      if (args.includes("ls-remote"))
        return remoteBranch ? "abc refs/heads/existing\n" : "";
      if (args.includes("merge-base") || args.includes("rev-parse"))
        return "base\n";
      if (args.includes("--name-only")) {
        if (args.includes("--diff-filter=D")) return "";
        if (args.includes("-z"))
          return pending ? "workflow.yml\0other.yml\0" : "";
        if (args.includes("abc")) return stale ? "workflow.yml\n" : "";
        return changed ? "workflow.yml\n" : "";
      }
      if (args.includes("--stat")) return "workflow.yml | 1 +\n";
      return "";
    }
    if (command === "gh" && args[1] === "list") return openPr;
    if (command === "gh" && args[1] === "create")
      return "https://github.com/example/destination/pull/1\n";
    throw new Error("Unexpected subprocess: " + command);
  });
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
  it("reuses an existing open PR and returns its URL even when unchanged", () => {
    remoteBranch = true;
    openPr = JSON.stringify({
      url: "https://github.com/example/destination/pull/4",
      title: "Sync workflows",
    });
    changed = false;
    expect(copyFiles(options).pullRequestUrl).toBe(
      "https://github.com/example/destination/pull/4",
    );
    expect(calls("git").some((args) => args.includes("fetch"))).toBe(true);
    expect(calls("gh").some((args) => args[1] === "create")).toBe(false);
    expect(pushes()).toHaveLength(0);
  });
  it("refreshes stale PR content even when selected files match main", () => {
    remoteBranch = true;
    openPr = JSON.stringify({
      url: "https://github.com/example/destination/pull/4",
    });
    changed = false;
    stale = true;
    expect(copyFiles(options).changed).toBe(true);
    expect(pushes()).toHaveLength(1);
    expect(calls("git").find((args) => args.includes("commit"))).toContain(
      "--allow-empty",
    );
  });
  it("replays only unselected pending files before copying", () => {
    remoteBranch = true;
    openPr = JSON.stringify({
      url: "https://github.com/example/destination/pull/4",
    });
    pending = true;
    stale = true;
    expect(copyFiles(options).changed).toBe(true);
    const patch = calls("git").find((args) => args.includes("--binary"));
    expect(patch).toContain(":(literal)other.yml");
    expect(patch?.some((arg) => arg.startsWith("--output="))).toBe(true);
    const apply = calls("git").find((args) => args.includes("apply"));
    expect(apply?.at(-1)).toMatch(/pending\.patch$/);
    expect(patch).not.toContain(":(literal)workflow.yml");
    expect(calls("git").some((args) => args.includes("apply"))).toBe(true);
  });
});
