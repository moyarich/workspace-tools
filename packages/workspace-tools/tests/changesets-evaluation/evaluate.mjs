import assert from "node:assert/strict";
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
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { planNativeRelease } from "../../src/prepare-release/prepare-release.ts";

const installation = process.argv[2];
assert(installation, "Pass the isolated Changesets installation directory");
const require = createRequire(join(installation, "package.json"));
const load = (name) => import(pathToFileURL(require.resolve(name)).href);
const { assembleReleasePlan } = await load("@changesets/assemble-release-plan");
const { applyReleasePlan } = await load("@changesets/apply-release-plan");
const { defaultConfig } = await load("@changesets/config");

const config = {
  ...defaultConfig,
  changelog: false,
  commit: false,
  format: false,
  privatePackages: { version: false, tag: false },
  ___experimentalUnsafeOptions_WILL_CHANGE_IN_PATCH: {
    ...defaultConfig.___experimentalUnsafeOptions_WILL_CHANGE_IN_PATCH,
    updateInternalDependents: "out-of-range",
    onlyUpdatePeerDependentsWhenOutOfRange: true,
  },
};
const results = [];
const record = (name, details) => {
  results.push({ name, ...details });
  console.log(name, JSON.stringify(details));
};
const root = mkdtempSync(join(tmpdir(), "workspace-changesets-evaluation-"));
try {
  const rootPackage = {
    name: "fixture",
    private: true,
    workspaces: ["packages/*"],
  };
  const definitions = {
    core: { name: "@example/core", version: "0.1.0" },
    addon: {
      name: "@example/addon",
      version: "0.1.0",
      dependencies: { "@example/core": "^0.1.0" },
    },
    consumer: {
      name: "@example/consumer",
      version: "0.1.0",
      dependencies: { "@example/addon": "0.1.0" },
    },
    compatible: {
      name: "@example/compatible",
      version: "0.1.0",
      dependencies: { "@example/core": ">=0.1.0 <1.0.0" },
    },
    dev: {
      name: "@example/dev",
      version: "0.1.0",
      devDependencies: { "@example/core": "^0.1.0" },
    },
    playground: {
      name: "@example/playground",
      private: true,
      version: "0.0.0",
      dependencies: { "@example/core": "*" },
    },
  };
  const write = (file, value) =>
    writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
  write(join(root, "package.json"), rootPackage);
  for (const [name, manifest] of Object.entries(definitions)) {
    const dir = join(root, "packages", name);
    mkdirSync(dir, { recursive: true });
    write(join(dir, "package.json"), manifest);
    writeFileSync(
      join(dir, "CHANGELOG.md"),
      "# Changelog\n\n## [0.1.0] - 2026-01-01\n\n- Historical notes.\n",
    );
  }
  const readPackages = () => ({
    rootDir: root,
    rootPackage: {
      dir: root,
      packageJson: JSON.parse(readFileSync(join(root, "package.json"), "utf8")),
    },
    tool: { type: "npm" },
    packages: Object.keys(definitions).map((name) => {
      const dir = join(root, "packages", name);
      return {
        dir,
        packageJson: JSON.parse(
          readFileSync(join(dir, "package.json"), "utf8"),
        ),
      };
    }),
  });
  const snapshot = () =>
    Object.fromEntries(
      Object.keys(definitions).flatMap((name) =>
        ["package.json", "CHANGELOG.md"].map((file) => {
          const path = join(root, "packages", name, file);
          return [path, readFileSync(path, "utf8")];
        }),
      ),
    );
  const changesets = [
    {
      id: "evaluation-core",
      summary: "Reviewed feature.",
      releases: [{ name: "@example/core", type: "minor" }],
    },
  ];
  const before = snapshot();
  const packages = readPackages();
  const plan = assembleReleasePlan(changesets, packages, config, undefined);
  assert.deepEqual(snapshot(), before, "Planning must not write files");
  const versions = Object.fromEntries(
    plan.releases.map((release) => [release.name, release.newVersion]),
  );
  assert.equal(versions["@example/core"], "0.2.0");
  assert.equal(versions["@example/addon"], "0.1.1");
  assert.equal(versions["@example/consumer"], "0.1.1");
  assert.equal(versions["@example/compatible"], undefined);
  assert.equal(versions["@example/dev"], "0.1.0");
  const current = planNativeRelease(root, "@example/core", {
    mode: "bump",
    bump: "minor",
  }).manifest;
  assert.deepEqual(snapshot(), before);
  record("planning and propagation", {
    changesets: versions,
    workspaceTools: Object.fromEntries(
      current.packages.map((p) => [p.name, p.version]),
    ),
  });

  const touched = await applyReleasePlan(plan, packages, config);
  const after = snapshot();
  assert.equal(
    JSON.parse(after[join(root, "packages/core/package.json")]).version,
    "0.2.0",
  );
  assert.equal(
    JSON.parse(after[join(root, "packages/addon/package.json")]).dependencies[
      "@example/core"
    ],
    "^0.2.0",
  );
  assert.equal(
    JSON.parse(after[join(root, "packages/consumer/package.json")])
      .dependencies["@example/addon"],
    "0.1.1",
  );
  for (const path of Object.keys(before).filter((path) =>
    path.endsWith("CHANGELOG.md"),
  ))
    assert.equal(after[path], before[path]);
  assert.equal(
    after[join(root, "packages/playground/package.json")],
    before[join(root, "packages/playground/package.json")],
  );
  assert(
    !existsSync(join(root, ".changeset")),
    "No Changesets directory should be required",
  );
  record("application without configuration files", {
    touched: touched.map((path) => path.replace(root, "")),
    changelogsPreserved: true,
  });

  const repeated = assembleReleasePlan(
    changesets,
    readPackages(),
    config,
    undefined,
  );
  assert.equal(
    repeated.releases.find((r) => r.name === "@example/core").newVersion,
    "0.3.0",
  );
  const normalized = readPackages();
  normalized.packages = normalized.packages.map((pkg) => ({
    ...pkg,
    packageJson: {
      ...pkg.packageJson,
      version: definitions[pkg.dir.split("/").at(-1)].version,
    },
  }));
  const baseline = assembleReleasePlan(
    changesets,
    normalized,
    config,
    undefined,
  );
  assert.equal(
    baseline.releases.find((r) => r.name === "@example/core").newVersion,
    "0.2.0",
  );
  record("already-bumped manifests", {
    directRepeat: "0.3.0",
    publishedBaseline: "0.2.0",
    requiresPolicy: true,
  });
  assert(!existsSync(join(root, ".changeset")));

  // Replay the actual planned dependency graph from published manifest snapshots.
  const published = structuredClone(packages);
  const replay = assembleReleasePlan(changesets, published, config, undefined);
  assert.deepEqual(replay.releases, plan.releases);
  const replayBefore = snapshot();
  await applyReleasePlan(replay, readPackages(), config);
  assert.deepEqual(
    snapshot(),
    replayBefore,
    "Replaying the same validated plan should be byte-idempotent",
  );
  record("full plan replay", {
    identicalReleasePlan: true,
    identicalFiles: true,
  });

  // Stable bump types cannot express arbitrary exact versions or npm prerelease modes.
  for (const [type, expected] of [
    ["patch", "0.1.1"],
    ["minor", "0.2.0"],
    ["major", "1.0.0"],
  ]) {
    const candidate = assembleReleasePlan(
      [
        {
          id: "stable",
          summary: "Stable bump",
          releases: [{ name: "@example/core", type }],
        },
      ],
      structuredClone(packages),
      config,
      undefined,
    );
    assert.equal(
      candidate.releases.find((r) => r.name === "@example/core").newVersion,
      expected,
    );
  }
  const exact = planNativeRelease(root, "@example/core", {
    mode: "exact",
    exactVersion: "5.2.3",
  }).manifest;
  assert.equal(
    exact.packages.find((p) => p.name === "@example/core").version,
    "5.2.3",
  );
  const prerelease = planNativeRelease(root, "@example/core", {
    mode: "bump",
    bump: "preminor",
  }).manifest;
  assert.equal(
    prerelease.packages.find((p) => p.name === "@example/core").version,
    "0.3.0-0",
  );
  record("version mode boundary", {
    stableBumps: true,
    exact: "5.2.3",
    preminor: "0.3.0-0",
    retainExistingResolver: true,
  });

  // A custom formatter can be loaded without installing the CLI. Use an isolated
  // git repository for the library's changeset provenance lookup.
  const { execFileSync } = await import("node:child_process");
  execFileSync("git", ["init", "-q"], { cwd: root });
  const formatter = join(root, "evaluation-changelog.mjs");
  writeFileSync(
    formatter,
    'export const getReleaseLine = (change) => "- " + change.summary;\nexport const getDependencyReleaseLine = (_, dependencies) => dependencies.map((d) => "- Updated " + d.name + " to " + d.newVersion + ".").join("\\n");\n',
  );
  const coreLog = join(root, "packages/core/CHANGELOG.md");
  const curated =
    "# Changelog\n\n## [Unreleased]\n\n### Fixed\n\n- Curated pending note.\n\n## [0.1.0] - 2026-01-01\n\n- Historical notes.\n";
  writeFileSync(coreLog, curated);
  const changelogConfig = {
    ...config,
    changelog: [pathToFileURL(formatter).href, null],
  };
  await applyReleasePlan(plan, readPackages(), changelogConfig);
  const generated = readFileSync(coreLog, "utf8");
  assert(generated.includes("Reviewed feature."));
  assert(generated.includes("## [Unreleased]"));
  assert(generated.includes("## [0.1.0] - 2026-01-01\n\n- Historical notes."));
  assert(generated.includes("Curated pending note."));
  record("native changelog boundary", {
    generated,
    unreleasedStillPresent: true,
    requiresKeepAChangelogAdapter: true,
  });

  // Reuse native release-note generation but let the adapter own the layout.
  // Categories are supplied by curated input, not guessed from version bumps.
  const { finalizeChangelog } = await import("./keep-a-changelog.mjs");
  const nativeEntry = generated.slice(
    generated.indexOf("### Minor Changes"),
    generated.indexOf("## [Unreleased]"),
  );
  const reviewedNotes =
    "### Added\n\n" +
    nativeEntry
      .split("\n")
      .filter((line) => line.startsWith("- "))
      .join("\n");
  const finalized = finalizeChangelog(
    curated,
    "0.2.0",
    reviewedNotes,
    undefined,
    "2026-01-02",
  );
  const expected =
    "# Changelog\n\n## [Unreleased]\n\n## [0.2.0] - 2026-01-02\n\n### Added\n\n- Reviewed feature.\n\n### Fixed\n\n- Curated pending note.\n\n## [0.1.0] - 2026-01-01\n\n- Historical notes.\n";
  assert.equal(finalized, expected);
  assert.equal(finalizeChangelog(finalized, "0.2.0", reviewedNotes), finalized);
  assert.equal(
    finalizeChangelog(
      curated,
      "0.2.0",
      "### Fixed\n\n- Curated pending note.",
    ).match(/Curated pending note/g).length,
    1,
  );
  assert.throws(
    () =>
      finalizeChangelog(
        curated,
        "0.2.0",
        "### Minor Changes\n\n- Unclassified note.",
      ),
    /Unsupported note category/,
  );
  assert.throws(
    () =>
      finalizeChangelog(
        curated.replace("## [0.1.0]", "## [0.2.0]"),
        "0.2.0",
        reviewedNotes,
      ),
    /require review/,
  );
  assert.throws(
    () =>
      finalizeChangelog(
        "# Changelog\n\n## [0.1.0]\n\n- Historical note.\n",
        "0.2.0",
        reviewedNotes,
      ),
    /leading Unreleased/,
  );
  const links =
    "\n[Unreleased]: https://example.com/compare/v0.1.0...HEAD\n[0.1.0]: https://example.com/releases/v0.1.0\n";
  assert(
    finalizeChangelog(curated + links, "0.2.0", reviewedNotes).endsWith(links),
  );
  record("Keep a Changelog structural adapter", {
    finalized,
    replayIdentical: true,
    duplicatesRemoved: true,
    ambiguousInputsRejected: true,
    historicalLinksPreserved: true,
  });

  const addonLog = readFileSync(
    join(root, "packages/addon/CHANGELOG.md"),
    "utf8",
  );
  assert(addonLog.includes("Updated @example/core to 0.2.0."));
  const dependencyNotes = addonLog
    .split("\n")
    .filter((line) => line.startsWith("- Updated "));
  const dependencyChangelog = finalizeChangelog(
    "",
    "0.1.1",
    "### Changed\n\n" + dependencyNotes.join("\n"),
  );
  assert(
    dependencyChangelog.includes(
      "### Changed\n\n- Updated @example/core to 0.2.0.",
    ),
  );
  const multiline = finalizeChangelog(
    curated,
    "0.2.0",
    "### Added\n\n- Parent note.\n  - Nested detail.\n  Continuation.",
  );
  assert(
    multiline.includes("- Parent note.\n  - Nested detail.\n  Continuation."),
  );
  const linkContext = {
    repository: "https://github.com/example/workspace",
    tag: "@example/core@0.2.0",
    previousTag: "@example/core@0.1.0",
  };
  const linked = finalizeChangelog(
    curated + links,
    "0.2.0",
    reviewedNotes,
    linkContext,
  );
  assert(
    linked.includes(
      "[Unreleased]: https://github.com/example/workspace/compare/%40example%2Fcore%400.2.0...HEAD",
    ),
  );
  assert(
    linked.includes(
      "[0.2.0]: https://github.com/example/workspace/compare/%40example%2Fcore%400.1.0...%40example%2Fcore%400.2.0",
    ),
  );
  assert(linked.includes("[0.1.0]: https://example.com/releases/v0.1.0"));
  assert.equal(
    finalizeChangelog(linked, "0.2.0", reviewedNotes, linkContext),
    linked,
  );
  const initial = finalizeChangelog(
    "",
    "0.1.0",
    "### Added\n\n- Initial feature.",
    { repository: linkContext.repository, tag: "@example/core@0.1.0" },
  );
  assert(
    initial.includes(
      "[0.1.0]: https://github.com/example/workspace/releases/tag/%40example%2Fcore%400.1.0",
    ),
  );
  record("extended changelog adapter", {
    nativeDependencyNotes: dependencyNotes,
    multilinePreserved: true,
    comparisonLinksUpdated: true,
    firstRelease: true,
  });

  // npm remains responsible for lockfile synchronization. Use a fixture with
  // only local workspace dependencies and prohibit external registry access.
  const lockRoot = mkdtempSync(join(tmpdir(), "workspace-changesets-lock-"));
  try {
    write(join(lockRoot, "package.json"), {
      name: "lock-fixture",
      version: "0.0.0",
      private: true,
      workspaces: ["packages/*"],
    });
    const lockPackages = ["core", "addon"].map((name) => {
      const dir = join(lockRoot, "packages", name);
      mkdirSync(dir, { recursive: true });
      const packageJson = {
        name: "@example/" + name,
        version: "0.1.0",
        ...(name === "addon"
          ? { dependencies: { "@example/core": "^0.1.0" } }
          : {}),
      };
      write(join(dir, "package.json"), packageJson);
      return { dir, packageJson };
    });
    const syncLock = () =>
      execFileSync(
        "npm",
        [
          "install",
          "--package-lock-only",
          "--ignore-scripts",
          "--no-audit",
          "--no-fund",
          "--offline",
        ],
        { cwd: lockRoot, stdio: "pipe" },
      );
    syncLock();
    const lockPath = join(lockRoot, "package-lock.json");
    const initialLock = readFileSync(lockPath, "utf8");
    const lockWorkspace = {
      rootDir: lockRoot,
      rootPackage: {
        dir: lockRoot,
        packageJson: JSON.parse(
          readFileSync(join(lockRoot, "package.json"), "utf8"),
        ),
      },
      tool: { type: "npm" },
      packages: lockPackages,
    };
    const lockPlan = assembleReleasePlan(
      changesets,
      lockWorkspace,
      config,
      undefined,
    );
    await applyReleasePlan(lockPlan, lockWorkspace, config);
    assert.equal(
      readFileSync(lockPath, "utf8"),
      initialLock,
      "Changesets does not synchronize npm lockfiles",
    );
    syncLock();
    const synchronized = readFileSync(lockPath, "utf8");
    const lock = JSON.parse(synchronized);
    assert.equal(lock.packages["packages/core"].version, "0.2.0");
    assert.equal(lock.packages["packages/addon"].version, "0.1.1");
    assert.equal(
      lock.packages["packages/addon"].dependencies["@example/core"],
      "^0.2.0",
    );
    syncLock();
    assert.equal(readFileSync(lockPath, "utf8"), synchronized);
    record("npm lockfile integration", {
      changesetsLeavesLockfileUnchanged: true,
      npmSynchronizesVersionsAndRanges: true,
      repeatedSyncIdentical: true,
    });
  } finally {
    rmSync(lockRoot, { recursive: true, force: true });
  }

  const { reconcileBaseline } = await import("./reconcile-baseline.mjs");
  const publishedVersions = Object.fromEntries(
    packages.packages
      .filter((p) => !p.packageJson.private)
      .map((p) => [p.packageJson.name, p.packageJson.version]),
  );
  const requests = [{ name: "@example/core", type: "minor" }];
  const reconciled = reconcileBaseline(
    assembleReleasePlan,
    packages,
    requests,
    publishedVersions,
    config,
  );
  assert.deepEqual(
    reconciled.plan.releases.map((r) => [r.name, r.newVersion]),
    plan.releases.map((r) => [r.name, r.newVersion]),
  );
  const ahead = structuredClone(packages);
  ahead.packages.find(
    (p) => p.packageJson.name === "@example/core",
  ).packageJson.version = "0.2.0";
  const aheadBefore = structuredClone(ahead);
  const aheadPlan = reconcileBaseline(
    assembleReleasePlan,
    ahead,
    requests,
    publishedVersions,
    config,
  );
  assert.equal(
    aheadPlan.plan.releases.find((r) => r.name === "@example/core").newVersion,
    "0.2.0",
  );
  assert.deepEqual(ahead, aheadBefore);
  const higher = structuredClone(ahead);
  higher.packages.find(
    (p) => p.packageJson.name === "@example/core",
  ).packageJson.version = "1.0.0";
  assert.equal(
    reconcileBaseline(
      assembleReleasePlan,
      higher,
      requests,
      publishedVersions,
      config,
    ).plan.releases.find((r) => r.name === "@example/core").newVersion,
    "1.0.0",
  );
  const arbitrary = structuredClone(ahead);
  arbitrary.packages.find(
    (p) => p.packageJson.name === "@example/core",
  ).packageJson.version = "0.2.5";
  assert.throws(
    () =>
      reconcileBaseline(
        assembleReleasePlan,
        arbitrary,
        requests,
        publishedVersions,
        config,
      ),
    /exact-version path/,
  );
  assert.throws(
    () =>
      reconcileBaseline(
        assembleReleasePlan,
        packages,
        requests,
        { ...publishedVersions, "@example/core": "0.2.0" },
        config,
      ),
    /behind published/,
  );
  assert.throws(
    () =>
      reconcileBaseline(assembleReleasePlan, packages, requests, {}, config),
    /Unknown publication state/,
  );
  const firstRelease = reconcileBaseline(
    assembleReleasePlan,
    packages,
    requests,
    { ...publishedVersions, "@example/core": null },
    config,
  );
  assert.deepEqual(firstRelease, {
    fallback: "first-release",
    first: [{ name: "@example/core", version: "0.1.0" }],
  });
  const preparedAgain = reconcileBaseline(
    assembleReleasePlan,
    readPackages(),
    requests,
    publishedVersions,
    config,
  );
  assert.equal(
    preparedAgain.plan.releases.find((r) => r.name === "@example/core")
      .newVersion,
    "0.2.0",
  );
  assert(preparedAgain.pending.includes("@example/addon"));
  assert(preparedAgain.pending.includes("@example/consumer"));
  record("published baseline reconciliation", {
    existingPlannedVersionPreserved: true,
    higherStableTargetPreserved: true,
    unknownStateRejected: true,
    firstReleaseFallback: true,
    arbitraryExactFallbackRequired: true,
    alreadyPreparedDependentsRequireReconciliation: preparedAgain.pending,
  });

  const { reconcileApproved } = await import("./reconcile-baseline.mjs");
  const approvedTargets = Object.fromEntries(
    plan.releases
      .filter((r) => r.type !== "none")
      .map((r) => [r.name, r.newVersion]),
  );
  const approvedWorkspace = readPackages();
  approvedWorkspace.packages.find(
    (p) => p.packageJson.name === "@example/compatible",
  ).packageJson.version = "0.1.1";
  const approvedReplay = reconcileApproved(
    assembleReleasePlan,
    approvedWorkspace,
    requests,
    publishedVersions,
    config,
    approvedTargets,
  );
  assert.deepEqual(
    Object.fromEntries(
      approvedReplay.plan.releases
        .filter((r) => r.type !== "none")
        .map((r) => [r.name, r.newVersion]),
    ),
    approvedTargets,
  );
  assert.deepEqual(approvedReplay.pending, ["@example/compatible"]);
  assert.throws(
    () =>
      reconcileApproved(
        assembleReleasePlan,
        approvedWorkspace,
        requests,
        publishedVersions,
        config,
        { ...approvedTargets, "@example/core": "0.1.1" },
      ),
    /downgrade/,
  );
  const approvedBefore = snapshot();
  await applyReleasePlan(approvedReplay.plan, readPackages(), config);
  assert.deepEqual(snapshot(), approvedBefore);
  record("approved dependent reconciliation", {
    approvedTargets,
    unrelatedPendingExcluded: approvedReplay.pending,
    replayIdentical: true,
  });

  console.log(JSON.stringify(results, null, 2));
} finally {
  rmSync(root, { recursive: true, force: true });
}
