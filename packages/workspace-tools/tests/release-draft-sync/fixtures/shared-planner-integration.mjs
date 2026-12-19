import assert from "node:assert/strict";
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

const cli = fileURLToPath(
  new URL("../../../dist/bin/workspace-prepare-release.mjs", import.meta.url),
);
const scenarios = [
  {
    name: "first release",
    current: "0.0.0",
    published: null,
    expected: "0.1.0",
  },
  {
    name: "patch release",
    current: "1.2.0",
    published: "1.2.0",
    expected: "1.2.1",
  },
  {
    name: "pending minor",
    current: "1.3.0",
    published: "1.2.0",
    expected: "1.3.0",
  },
];
const scratch = mkdtempSync(join(tmpdir(), "shared-release-planner-"));
try {
  for (const [index, scenario] of scenarios.entries()) {
    const root = join(scratch, String(index));
    const directory = "packages/example";
    const name = "@fixture/example";
    const manifest = join(root, directory, "package.json");
    const state = join(scratch, "state-" + index + ".json");
    const result = join(scratch, "plan-" + index + ".json");
    const git = (...args) =>
      execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
    const json = (file, value) =>
      writeFileSync(file, JSON.stringify(value, null, 2) + "\n");

    mkdirSync(join(root, directory), { recursive: true });
    json(join(root, "package.json"), {
      name: "release-planner-fixture",
      private: true,
      workspaces: ["packages/*"],
    });
    json(manifest, { name, version: scenario.current });
    writeFileSync(
      join(root, directory, "index.js"),
      "export const example = 1;\n",
    );
    json(state, { publishedVersions: { [name]: scenario.published } });
    git("init", "-q");
    git("config", "user.name", "Release self-test");
    git("config", "user.email", "release-test@example.invalid");
    git("add", ".");
    git("commit", "-qm", "feat: fixture package");
    const head = git("rev-parse", "HEAD");

    execFileSync(
      process.execPath,
      [
        cli,
        "--package",
        name,
        "--version-mode",
        "auto",
        "--version-bump",
        "patch",
        "--initial-version",
        "0.1.0",
        "--manifest",
        result,
        "--changesets-state",
        state,
      ],
      { cwd: root, stdio: "inherit" },
    );
    const plan = JSON.parse(readFileSync(result, "utf8"));
    assert.deepEqual(
      plan.packages,
      [
        {
          name,
          directory,
          currentVersion: scenario.current,
          version: scenario.expected,
        },
      ],
      scenario.name,
    );
    assert.equal(
      JSON.parse(readFileSync(manifest, "utf8")).version,
      scenario.current,
    );
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(git("tag", "--list"), "");
    assert.equal(git("rev-parse", "HEAD"), head);
    console.log("PASS: " + scenario.name);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
