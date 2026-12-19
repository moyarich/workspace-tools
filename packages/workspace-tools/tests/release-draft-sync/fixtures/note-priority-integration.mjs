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

const action = fileURLToPath(
  new URL("../../../dist/bin/workspace-tools.mjs", import.meta.url),
);
const scenario = process.argv[2];
const scenarios = [
  "existing",
  "changelog",
  "release-drafter",
  "commits",
  "minimal",
];
assert(scenarios.includes(scenario), "Unknown note priority fixture");
const root = mkdtempSync(join(tmpdir(), "release-note-priority-"));
try {
  const git = (...args) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  git("init", "-q");
  git("config", "user.name", "Release self-test");
  git("config", "user.email", "release-test@example.invalid");
  mkdirSync(join(root, "packages/example"), { recursive: true });
  writeFileSync(
    join(root, "packages/example/index.js"),
    "export const example = 1;\n",
  );
  git("add", ".");
  git(
    "commit",
    "-qm",
    scenario === "minimal"
      ? "chore: setup fixture"
      : "feat: scoped improvement",
  );
  writeFileSync(join(root, "outside.txt"), "outside");
  git("add", "outside.txt");
  git("commit", "-qm", "feat: unrelated improvement");
  const seed = git("rev-parse", "HEAD");
  const existing = join(root, "existing.md");
  const generated = join(root, "generated.md");
  const changelog = join(root, "CHANGELOG.md");
  const result = join(root, "result.md");
  const output = join(root, "output");
  const manual =
    "<!-- release-draft-sync:target=example -->\n<!-- release-draft-sync:seed-sha=original source=existing -->\nManual notes";
  const native =
    "### Features\n\n- Native improvement <!-- release-draft-sync:pr=42 -->";
  const boilerplate = "## Release notes\n\n- No changes.";
  const rank = scenarios.indexOf(scenario);
  if (rank === 0) writeFileSync(existing, manual);
  if (rank <= 1)
    writeFileSync(
      changelog,
      "# Changelog\n\n## 0.2.0\n- Wrong version\n\n## 0.1.0\n- Curated improvement\n",
    );
  writeFileSync(generated, rank <= 2 ? native : boilerplate);
  const run = () => {
    writeFileSync(output, "");
    execFileSync(process.execPath, [action, "release-draft-sync"], {
      cwd: root,
      env: {
        ...process.env,
        INPUT_EXISTING_BODY_FILE: existing,
        INPUT_GENERATED_BODY_FILE: generated,
        INPUT_OUTPUT_FILE: result,
        INPUT_CHANGELOG_PATH: changelog,
        INPUT_TAG: "example@0.1.0",
        INPUT_PACKAGE_NAME: "example",
        INPUT_VERSION: "0.1.0",
        INPUT_TARGET_KEY: "example",
        INPUT_SEED_SHA: seed,
        INPUT_TARGET_PATH: "packages/example",
        GITHUB_OUTPUT: output,
      },
    });
    assert(readFileSync(output, "utf8").includes("body-file=" + result));
    return readFileSync(result, "utf8");
  };
  const body = run();
  const expected = [
    "Manual notes",
    "Curated improvement",
    "Native improvement",
    "scoped improvement",
    "source=missing",
  ][rank];
  assert(body.includes(expected), body);
  assert(
    body.includes("source=" + (scenario === "minimal" ? "missing" : scenario)),
    body,
  );
  assert(body.includes("release-draft-sync:target=example"));
  assert(body.includes("seed-sha=" + (rank === 0 ? "original" : seed)));
  for (const forbidden of [
    "Wrong version",
    "unrelated improvement",
    "No changes.",
  ])
    assert(!body.includes(forbidden), body);
  const lower = [
    "Curated improvement",
    "Native improvement",
    "scoped improvement",
  ];
  for (const forbidden of lower.slice(rank)) {
    if (rank === 0 && forbidden === "Native improvement") continue;
    assert(!body.includes(forbidden), body);
  }
  // Repeat using the existing draft, with the same input and generated PR.
  writeFileSync(existing, body);
  const repeated = run();
  assert(repeated.includes(expected));
  assert.equal(
    repeated.split("release-draft-sync:pr=42").length - 1,
    rank <= 2 ? 1 : 0,
  );
  assert(repeated.includes("seed-sha=" + (rank === 0 ? "original" : seed)));
  if (rank !== 1) assert.equal(repeated, body);
  assert.equal(git("tag", "--list"), "");
  assert.equal(git("rev-parse", "HEAD"), seed);
  console.log("PASS: " + scenario);
} finally {
  rmSync(root, { recursive: true, force: true });
}
