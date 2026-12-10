import assert from "node:assert/strict";
import { pendingDeclaredReleases } from "../../src/prepare-release/publication-state.ts";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const declared = [
  { name: "@fixture/core", version: "0.1.1" },
  { name: "@fixture/ui", version: "0.2.0" },
  { name: "@fixture/unchanged", version: "0.1.0" },
  { name: "@fixture/older", version: "0.1.0" },
  { name: "@fixture/first", version: "0.1.0" },
];
assert.deepEqual(
  pendingDeclaredReleases(declared, {
    "@fixture/core": "0.1.0",
    "@fixture/ui": "0.1.0",
    "@fixture/unchanged": "0.1.0",
    "@fixture/older": "0.2.0",
    "@fixture/first": null,
  }),
  [declared[0], declared[1], declared[4]],
);
assert.throws(
  () => pendingDeclaredReleases(declared, {}),
  /Missing verified publication state/,
);

const cli = fileURLToPath(
  new URL("../../dist/bin/workspace-prepare-release.mjs", import.meta.url),
);
const root = mkdtempSync(join(tmpdir(), "workspace-release-production-"));
try {
  const write = (path, data) =>
    writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
  write(join(root, "package.json"), {
    name: "fixture",
    private: true,
    version: "0.0.0",
    workspaces: ["packages/*"],
  });
  const manifests = {
    core: { name: "@fixture/core", version: "0.2.0" },
    addon: {
      name: "@fixture/addon",
      version: "0.1.0",
      dependencies: { "@fixture/core": "^0.1.0" },
    },
    playground: {
      name: "@fixture/playground",
      private: true,
      version: "0.0.0",
      dependencies: { "@fixture/core": "*" },
    },
  };
  for (const [name, manifest] of Object.entries(manifests)) {
    mkdirSync(join(root, "packages", name), { recursive: true });
    write(join(root, "packages", name, "package.json"), manifest);
  }
  const state = join(root, "state.json");
  const coreLog = join(root, "packages/core/CHANGELOG.md");
  const addonLog = join(root, "packages/addon/CHANGELOG.md");
  const originalLog =
    "# Changelog\n\n## [Unreleased]\n\n### Fixed\n\n- Curated fix.\n\n## [0.1.0]\n\n- Historical notes.\n";
  writeFileSync(coreLog, originalLog);
  const changelogs = {
    "@fixture/core": { notes: "### Added\n\n- Reviewed feature." },
    "@fixture/addon": {},
  };
  write(state, {
    publishedVersions: { "@fixture/core": "0.1.0", "@fixture/addon": "0.1.0" },
    changelogs,
  });
  const run = (...args) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [
          cli,
          "--package",
          "@fixture/core",
          "--version-mode",
          "bump",
          "--version-bump",
          "minor",
          "--changesets-state",
          state,
          ...args,
        ],
        {
          cwd: root,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          env: { ...process.env, npm_config_offline: "true" },
        },
      ),
    );
  const before = Object.keys(manifests).map((name) =>
    readFileSync(join(root, "packages", name, "package.json"), "utf8"),
  );
  const preview = run();
  assert.deepEqual(
    Object.fromEntries(preview.packages.map((p) => [p.name, p.version])),
    { "@fixture/core": "0.2.0", "@fixture/addon": "0.1.1" },
  );
  assert.deepEqual(
    Object.keys(manifests).map((name) =>
      readFileSync(join(root, "packages", name, "package.json"), "utf8"),
    ),
    before,
  );
  assert(!existsSync(join(root, "package-lock.json")));
  assert.equal(readFileSync(coreLog, "utf8"), originalLog);
  assert(!existsSync(addonLog));
  assert(preview.changedFiles.includes(coreLog));
  assert(preview.changedFiles.includes(addonLog));
  // Fileless output must never schedule changelog writes, even with --write.
  const jsonNotes = run("--changelog-output", "json");
  assert(!jsonNotes.changedFiles.includes(coreLog));
  assert(!jsonNotes.changedFiles.includes(addonLog));
  const coreNotes = jsonNotes.changelogs.find(
    (entry) => entry.name === "@fixture/core",
  );
  assert.equal(coreNotes.version, "0.2.0");
  assert.match(coreNotes.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(coreNotes.changelog.added, ["Reviewed feature."]);
  assert.deepEqual(coreNotes.changelog.fixed, ["Curated fix."]);
  assert(!coreNotes.markdown.includes("Historical notes."));
  const markdownManifest = join(root, "markdown-manifest.json");
  const markdown = execFileSync(
    process.execPath,
    [
      cli,
      "--package",
      "@fixture/core",
      "--version-mode",
      "bump",
      "--version-bump",
      "minor",
      "--changesets-state",
      state,
      "--changelog-output",
      "stdout",
      "--manifest",
      markdownManifest,
    ],
    { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  assert(markdown.startsWith("# @fixture/addon\n\n"));
  assert(markdown.includes("# @fixture/core\n\n"));
  assert(markdown.includes("- Reviewed feature."));
  assert(!markdown.includes("Historical notes."));
  assert(
    !Object.hasOwn(
      JSON.parse(readFileSync(markdownManifest, "utf8")),
      "changelogs",
    ),
  );
  const appliedNotes = run("--changelog-output", "json", "--write");
  assert.equal(appliedNotes.changelogs.length, 2);
  assert.equal(readFileSync(coreLog, "utf8"), originalLog);
  assert(!existsSync(addonLog));
  assert.equal(
    JSON.parse(readFileSync(join(root, "packages/addon/package.json"), "utf8"))
      .version,
    "0.1.1",
  );
  // Restore the fixture so the following legacy file-mode tests use the original baseline.
  Object.keys(manifests).forEach((name, i) =>
    writeFileSync(join(root, "packages", name, "package.json"), before[i]),
  );
  rmSync(join(root, "package-lock.json"));

  // Persist the machine-readable manifest separately from npm's output.
  const output = join(root, "release.json");
  execFileSync(
    process.execPath,
    [
      cli,
      "--package",
      "@fixture/core",
      "--version-mode",
      "bump",
      "--version-bump",
      "minor",
      "--changesets-state",
      state,
      "--write",
      "--manifest",
      output,
    ],
    {
      cwd: root,
      stdio: "pipe",
      env: { ...process.env, npm_config_offline: "true" },
    },
  );
  const applied = JSON.parse(readFileSync(output, "utf8"));
  assert.deepEqual(applied.packages, preview.packages);
  const lock = JSON.parse(
    readFileSync(join(root, "package-lock.json"), "utf8"),
  );
  assert.equal(lock.packages["packages/core"].version, "0.2.0");
  assert.equal(lock.packages["packages/addon"].version, "0.1.1");
  assert.equal(
    lock.packages["packages/addon"].dependencies["@fixture/core"],
    "^0.2.0",
  );
  assert.equal(
    readFileSync(join(root, "packages/playground/package.json"), "utf8"),
    before[2],
  );
  assert(!existsSync(join(root, ".changeset")));
  const finalized = readFileSync(coreLog, "utf8");
  assert.match(finalized, /## \[0\.2\.0\] - \d{4}-\d{2}-\d{2}/);
  assert(finalized.includes("### Added\n\n- Reviewed feature."));
  assert(finalized.includes("### Fixed\n\n- Curated fix."));
  assert(finalized.includes("## [0.1.0]\n\n- Historical notes."));
  assert(
    readFileSync(addonLog, "utf8").includes(
      "### Changed\n\n- Updated @fixture/core to 0.2.0.",
    ),
  );
  write(state, {
    publishedVersions: { "@fixture/core": "0.1.0", "@fixture/addon": "0.1.0" },
    approvedTargets: Object.fromEntries(
      applied.packages.map((p) => [p.name, p.version]),
    ),
    changelogs,
  });
  const replay = run();
  assert.equal(replay.changedFiles.length, 0);
  assert.deepEqual(
    replay.packages.map((p) => [p.name, p.version]),
    preview.packages.map((p) => [p.name, p.version]),
  );
  console.log(
    "Production CLI preview, application, lockfile and approved replay passed.",
  );

  // Advanced peer ranges must remain internal edges even when the published
  // baseline is outside the current range (as in an unpublished release draft).
  const advancedRoot = mkdtempSync(join(tmpdir(), "workspace-advanced-peer-"));
  try {
    write(join(advancedRoot, "package.json"), {
      name: "advanced-fixture",
      private: true,
      workspaces: ["packages/*"],
    });
    const coreDir = join(advancedRoot, "packages/core");
    const uiDir = join(advancedRoot, "packages/ui");
    mkdirSync(coreDir, { recursive: true });
    mkdirSync(uiDir, { recursive: true });
    write(join(coreDir, "package.json"), {
      name: "@fixture/core",
      version: "0.1.1",
    });
    write(join(uiDir, "package.json"), {
      name: "@fixture/ui",
      version: "0.2.0",
      peerDependencies: { "@fixture/core": "^0.1.1" },
    });
    const advancedState = join(advancedRoot, "state.json");
    write(advancedState, {
      publishedVersions: {
        "@fixture/core": "0.1.0",
        "@fixture/ui": "0.1.0",
      },
      approvedTargets: {
        "@fixture/core": "0.1.1",
        "@fixture/ui": "0.2.0",
      },
    });
    const advancedRun = (...args) =>
      JSON.parse(
        execFileSync(
          process.execPath,
          [
            cli,
            "--package",
            "@fixture/core",
            "--changesets-state",
            advancedState,
            ...args,
          ],
          {
            cwd: advancedRoot,
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
            env: { ...process.env, npm_config_offline: "true" },
          },
        ),
      );
    const advanced = advancedRun();
    assert.deepEqual(
      Object.fromEntries(advanced.packages.map((p) => [p.name, p.version])),
      { "@fixture/core": "0.1.1", "@fixture/ui": "0.2.0" },
    );
    assert.deepEqual(advanced.pending, []);
    advancedRun("--write");
    assert.equal(
      JSON.parse(readFileSync(join(uiDir, "package.json"), "utf8"))
        .peerDependencies["@fixture/core"],
      "^0.1.1",
    );
    // A new target outside the actual range still propagates the peer update.
    write(advancedState, {
      publishedVersions: {
        "@fixture/core": "0.1.0",
        "@fixture/ui": "0.1.0",
      },
      approvedTargets: {
        "@fixture/core": "0.2.0",
        "@fixture/ui": "0.2.0",
      },
    });
    advancedRun("--write");
    assert.equal(
      JSON.parse(readFileSync(join(uiDir, "package.json"), "utf8"))
        .peerDependencies["@fixture/core"],
      "^0.2.0",
    );
  } finally {
    rmSync(advancedRoot, { recursive: true, force: true });
  }

  // Test Git notes and the dedicated flag against a real package-scoped history.
  const git = (...args) =>
    execFileSync("git", args, { cwd: root, stdio: "pipe" });
  git("init", "-q");
  git("config", "user.email", "fixture@example.invalid");
  git("config", "user.name", "Fixture");
  git("add", ".");
  git("commit", "-qm", "chore: baseline");
  git("tag", "@fixture/core@v0.1.0");
  git("tag", "@fixture/addon@v0.1.0");
  writeFileSync(
    join(root, "packages/core/index.js"),
    "export const value = 1;\n",
  );
  git("add", "packages/core/index.js");
  git("commit", "-qm", "feat(core): add value");
  writeFileSync(join(root, "packages/playground/index.js"), "// unrelated\n");
  git("add", "packages/playground/index.js");
  git("commit", "-qm", "fix: unrelated playground");
  writeFileSync(coreLog, originalLog);
  rmSync(addonLog);
  write(state, {
    publishedVersions: { "@fixture/core": "0.1.0", "@fixture/addon": "0.1.0" },
    approvedTargets: Object.fromEntries(
      applied.packages.map((p) => [p.name, p.version]),
    ),
    changelogs: {
      "@fixture/addon": { notes: "### Changed\n\n- Updated core." },
    },
  });
  assert(run("--changelog").changedFiles.includes(coreLog));
  assert(run("--changelog-from-git").changedFiles.includes(coreLog));
  const diagnostics = join(root, "diagnostics.json");
  const withReport = run("--changelog-from-git", "--report", diagnostics);
  const report = JSON.parse(readFileSync(diagnostics, "utf8"));
  assert(!Object.hasOwn(withReport, "report"));
  assert.equal(
    report.packages.find((p) => p.name === "@fixture/core").publishedVersion,
    "0.1.0",
  );
  assert.equal(
    report.packages.find((p) => p.name === "@fixture/core").reason,
    "selected",
  );
  assert.deepEqual(
    report.packages.find((p) => p.name === "@fixture/core").gitBaseline.tags,
    ["@fixture/core@v0.1.0"],
  );
  assert.equal(
    report.packages.find((p) => p.name === "@fixture/addon").reason,
    "approved target",
  );
  assert.deepEqual(report.pending, []);
  assert.deepEqual(report.excludedPending, []);
  assert.equal(readFileSync(coreLog, "utf8"), originalLog);
  run("--changelog-from-git", "--write");
  assert(readFileSync(coreLog, "utf8").includes("- add value"));
  assert(!readFileSync(coreLog, "utf8").includes("unrelated playground"));
  assert.equal(run("--changelog-from-git").changedFiles.length, 0);

  // Exercise real CLI discovery via an isolated npm executable fixture.
  // No network, registry token, or consumer configuration is required.
  const mockBin = join(root, "mock-bin");
  mkdirSync(mockBin);
  const npmMock = join(mockBin, "npm");
  writeFileSync(
    npmMock,
    "#!/usr/bin/env node\n" +
      [
        "const args = process.argv.slice(2);",
        'if (args[0] !== "view" || args[2] !== "versions" || !args.includes("--prefer-online")) process.exit(99);',
        'if (process.env.FIXTURE_STRUCTURED_404) { console.log(JSON.stringify({error:{code:"E404"}})); process.exit(1); }',
        'if (process.env.FIXTURE_REGISTRY_FAILURE) { console.error("E404"); process.exit(1); }',
        'if (args[1] === "@fixture/core") console.log(JSON.stringify(["0.1.0", "0.3.0-beta.1", "0.0.9"]));',
        'else if (args[1] === "@fixture/addon") console.log(JSON.stringify("0.1.0"));',
        "else process.exit(98);",
      ].join("\n") +
      "\n",
    { mode: 0o755 },
  );
  const args = [
    cli,
    "--package",
    "@fixture/core",
    "--version-mode",
    "bump",
    "--version-bump",
    "minor",
  ];
  const env = { ...process.env, PATH: mockBin + ":" + process.env.PATH };
  const discovered = JSON.parse(
    execFileSync(process.execPath, args, {
      cwd: root,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  );
  assert.equal(
    discovered.packages.find((p) => p.name === "@fixture/core").version,
    "0.2.0",
  );
  assert(discovered.pending.includes("@fixture/addon"));
  assert.throws(
    () =>
      execFileSync(process.execPath, args, {
        cwd: root,
        env: { ...env, FIXTURE_REGISTRY_FAILURE: "1" },
        stdio: ["ignore", "pipe", "pipe"],
      }),
    /Unable to verify publication state/,
  );
  console.log("Automatic registry discovery and fail-closed errors passed.");

  // Explicit null is independently confirmed unpublished state, unlike a 404.
  const firstDir = join(root, "packages", "first");
  mkdirSync(firstDir);
  const firstManifest = join(firstDir, "package.json");
  write(firstManifest, { name: "@fixture/first", version: "0.0.0" });
  const provisionalArgs = [
    cli,
    "--package",
    "@fixture/first",
    "--draft-scope",
    "--initial-version",
    "0.3.2",
  ];
  const provisionalRun = (args) =>
    execFileSync(process.execPath, args, {
      cwd: root,
      env: { ...env, FIXTURE_STRUCTURED_404: "1" },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  const provisional = JSON.parse(provisionalRun(provisionalArgs));
  assert.equal(provisional.packages[0].version, "0.3.2");
  assert.deepEqual(provisional.changedFiles, []);
  assert.equal(
    JSON.parse(readFileSync(firstManifest, "utf8")).version,
    "0.0.0",
  );
  assert.throws(
    () =>
      provisionalRun(provisionalArgs.filter((arg) => arg !== "--draft-scope")),
    /Unable to verify publication state/,
  );
  assert.throws(
    () => provisionalRun([...provisionalArgs, "--write"]),
    /Draft scope requires/,
  );
  git("tag", "@fixture/first@0.1.0");
  assert.throws(
    () => provisionalRun(provisionalArgs),
    /Unable to verify publication state/,
  );
  git("tag", "-d", "@fixture/first@0.1.0");

  write(state, {
    publishedVersions: {
      "@fixture/core": "0.1.0",
      "@fixture/addon": "0.1.0",
      "@fixture/first": null,
    },
    excludedPending: ["@fixture/core", "@fixture/addon"],
    changelogs: {
      "@fixture/first": { notes: "### Added\n\n- Expose the first value." },
    },
  });
  const firstArgs = [
    cli,
    "--package",
    "@fixture/first",
    "--version-mode",
    "auto",
    "--initial-version",
    "0.3.2",
    "--changesets-state",
    state,
  ];
  const firstRun = (...extra) =>
    JSON.parse(
      execFileSync(process.execPath, [...firstArgs, ...extra], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, npm_config_offline: "true" },
      }),
    );
  // Missing notes fail explicitly for every output mode, without writing.
  const firstState = JSON.parse(readFileSync(state, "utf8"));
  write(state, { ...firstState, changelogs: undefined });
  for (const args of [
    ["--changelog-output", "json"],
    ["--changelog-output", "stdout"],
    ["--changelog"],
  ]) {
    assert.throws(
      () => firstRun(...args),
      /Missing release notes: @fixture\/first@0\.3\.2/,
    );
  }
  assert(!existsSync(join(firstDir, "CHANGELOG.md")));
  // Package-scoped history supplies real notes when curated notes are absent.
  writeFileSync(join(firstDir, "index.js"), "export const first = 1;\n");
  git("add", "packages/first/index.js");
  git("commit", "-qm", "feat: expose first value");
  const fallback = firstRun("--changelog-output", "json");
  assert.deepEqual(fallback.changelogs[0].changelog.added, [
    "expose first value",
  ]);
  assert(!existsSync(join(firstDir, "CHANGELOG.md")));
  write(state, firstState);
  const firstPreview = firstRun();
  assert.equal(
    firstPreview.packages.find((p) => p.name === "@fixture/first").version,
    "0.3.2",
  );
  assert.equal(
    JSON.parse(readFileSync(firstManifest, "utf8")).version,
    "0.0.0",
  );
  assert(!existsSync(join(firstDir, "CHANGELOG.md")));
  firstRun("--write");
  assert.equal(
    JSON.parse(readFileSync(firstManifest, "utf8")).version,
    "0.3.2",
  );
  assert(
    readFileSync(join(firstDir, "CHANGELOG.md"), "utf8").includes("## [0.3.2]"),
  );
  assert.equal(firstRun().changedFiles.length, 0);
  console.log(
    "Explicit first release, custom initial version, and replay passed.",
  );

  // Unsupported version modes must use the established resolver without npm
  // registry discovery. Engine selection is internal, not a CLI option.
  const nativeArgs = [cli, "--package", "@fixture/core"];
  const nativeRun = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, [...nativeArgs, ...args], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...env, FIXTURE_REGISTRY_FAILURE: "1" },
      }),
    );
  for (const mode of [
    ["--version-mode", "exact", "--exact-version", "5.2.3"],
    ["--version-mode", "package-json"],
    ["--version-mode", "bump", "--version-bump", "preminor"],
    ["--version-mode", "bump", "--version-bump", "prerelease"],
  ]) {
    const result = nativeRun(...mode);
    assert(result.packages.some((pkg) => pkg.name === "@fixture/core"));
    assert.throws(
      () => nativeRun(...mode, "--engine", "native"),
      /unknown option.*--engine/i,
    );
  }
  assert.throws(
    () =>
      nativeRun(
        "--version-mode",
        "exact",
        "--exact-version",
        "5.2.3",
        "--changesets-state",
        state,
      ),
    /Release state cannot be applied/,
  );
  console.log(
    "Native-only version modes resolve without registry access; obsolete engine selection is rejected.",
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
