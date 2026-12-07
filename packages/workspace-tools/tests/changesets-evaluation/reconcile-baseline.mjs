import semver from "semver";

// Evaluation only: the caller supplies verified published versions, not merely
// a tag list. Never modify the input workspace or its real manifests.
export function reconcileBaseline(
  assemble,
  workspace,
  requests,
  publishedVersions,
  config,
  initialVersion = "0.1.0",
) {
  if (!semver.valid(initialVersion) || semver.prerelease(initialVersion))
    throw new Error("Invalid initial stable version");
  const normalized = structuredClone(workspace);
  const selected = new Map(requests.map(({ name, type }) => [name, type]));
  if (selected.size !== requests.length)
    throw new Error("Duplicate release request");
  const originals = new Map(
    workspace.packages.map((p) => [p.packageJson.name, p.packageJson.version]),
  );
  const first = [];
  const changesets = [];
  for (const pkg of normalized.packages) {
    const { name, version } = pkg.packageJson;
    if (pkg.packageJson.private) {
      if (selected.has(name))
        throw new Error("Private release request: " + name);
      continue;
    }
    if (!semver.valid(version) || semver.prerelease(version))
      throw new Error("Unsupported manifest version: " + name);
    if (!Object.hasOwn(publishedVersions, name))
      throw new Error("Unknown publication state: " + name);
    const published = publishedVersions[name];
    if (
      published !== null &&
      (!semver.valid(published) || semver.prerelease(published))
    )
      throw new Error("Unsupported published version: " + name);
    if (published && semver.lt(version, published))
      throw new Error("Manifest behind published version: " + name);
    const requested = selected.get(name);
    if (requested && !["patch", "minor", "major"].includes(requested))
      throw new Error("Unsupported bump: " + requested);
    if (published === null) {
      if (requested)
        first.push({
          name,
          version: semver.gt(version, initialVersion)
            ? version
            : initialVersion,
        });
      continue;
    }
    pkg.packageJson.version = published;
    if (!requested) continue;
    const minimum = semver.inc(published, requested);
    const target = semver.gt(version, minimum) ? version : minimum;
    const type = ["patch", "minor", "major"].find(
      (bump) => semver.inc(published, bump) === target,
    );
    if (!type)
      throw new Error("Planned version requires exact-version path: " + name);
    changesets.push({
      id: "evaluation-" + changesets.length,
      summary: "Reviewed release",
      releases: [{ name, type }],
    });
  }
  for (const name of selected.keys())
    if (!originals.has(name)) throw new Error("Unknown package: " + name);
  if (first.length) {
    // Native stable bumps cannot express the initial-version policy reliably.
    // Do not silently drop first releases or their dependency relationships.
    return { fallback: "first-release", first };
  }
  const plan = assemble(changesets, normalized, config, undefined);
  for (const release of plan.releases) {
    if (
      release.type !== "none" &&
      semver.lt(release.newVersion, originals.get(release.name))
    ) {
      throw new Error(
        "Dependent target would downgrade manifest: " + release.name,
      );
    }
  }
  // A normalized graph can omit a dependent whose manifest has already moved.
  // Report that case for explicit reconciliation instead of asserting completeness.
  const planned = new Set(
    plan.releases.filter((r) => r.type !== "none").map((r) => r.name),
  );
  const pending = normalized.packages
    .filter(
      (p) =>
        !p.packageJson.private &&
        publishedVersions[p.packageJson.name] &&
        semver.gt(originals.get(p.packageJson.name), p.packageJson.version) &&
        !planned.has(p.packageJson.name),
    )
    .map((p) => p.packageJson.name);
  return { plan, pending };
}

// A previously approved release manifest is an explicit selection, not a guess
// based on current dependency ranges. Require verified targets and rerun planning.
export function reconcileApproved(
  assemble,
  workspace,
  requests,
  publishedVersions,
  config,
  approvedTargets,
) {
  const explicit = new Map(requests.map((r) => [r.name, r.type]));
  for (const [name, target] of Object.entries(approvedTargets)) {
    const pkg = workspace.packages.find((p) => p.packageJson.name === name);
    if (
      !pkg ||
      pkg.packageJson.private ||
      !semver.valid(target) ||
      !publishedVersions[name]
    )
      throw new Error("Invalid approved target: " + name);
    if (semver.gt(pkg.packageJson.version, target))
      throw new Error("Approved target would downgrade manifest: " + name);
    const bump = ["patch", "minor", "major"].find(
      (type) => semver.inc(publishedVersions[name], type) === target,
    );
    if (!bump)
      throw new Error("Approved target requires exact-version path: " + name);
    if (!explicit.has(name)) explicit.set(name, bump);
  }
  const result = reconcileBaseline(
    assemble,
    workspace,
    [...explicit].map(([name, type]) => ({ name, type })),
    publishedVersions,
    config,
  );
  if (!result.plan) return result;
  for (const [name, target] of Object.entries(approvedTargets)) {
    if (
      result.plan.releases.find((r) => r.name === name)?.newVersion !== target
    )
      throw new Error("Approved target conflicts with release plan: " + name);
  }
  return result;
}
