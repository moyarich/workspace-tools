# Changesets release-engine evaluation

The programmatic APIs can assemble an in-memory release plan and apply it without a `.changeset` directory. The fixture runs in a disposable workspace and deliberately disables native changelog generation.

## Observed policy differences

For a minor release of a core package at 0.1.0:

| Package                    | Workspace Tools | Changesets |
| -------------------------- | --------------- | ---------- |
| Core                       | 0.2.0           | 0.2.0      |
| Incompatible addon         | 0.2.0           | 0.1.1      |
| Transitive consumer        | 0.2.0           | 0.1.1      |
| Development-only dependent | 0.2.0           | 0.1.0      |
| Compatible dependent       | Unchanged       | Unchanged  |
| Private playground         | Unchanged       | 0.0.0      |

Changesets reports the development-only dependent and private playground in its plan even though their versions do not change. The application reports the private manifest as touched, but the fixture verifies its contents remain identical. A production adapter must distinguish versioned releases from dependency-only edits and validate actual file differences.

Repeating the same minor request against the updated core manifest yields 0.3.0. Normalizing the input version to the original baseline yields 0.2.0. This demonstrates the need for published-baseline reconciliation; it does not establish full idempotency for arbitrary dependency graphs.

## Adoption boundaries

Retain package selection, published-release lookup, exact and prerelease policies, release identity, lockfile synchronization and publishing in Workspace Tools. Evaluate replacing the stable bump propagation and manifest application in `prepare-release.ts` first. Keep curated changelog handling separate until native formatting and historical preservation are verified.

Run the evaluation through the dedicated Changesets self-test workflow. No production dependency or CLI behavior changes are introduced by this evaluation.

## Extended evaluation results

The extended fixture verified patch, minor and major planning, byte-identical replay of an identical validated plan, and retention of the existing exact and preminor resolvers. This is plan replay, not proof that recomputing a plan from arbitrary current manifests is idempotent.

A custom formatter successfully emitted reviewed release notes without the Changesets CLI. Native application preserved historical notes but inserted an unbracketed version heading and a Minor Changes heading above the existing Unreleased section. It did not consume the curated pending note. Therefore disable Changesets changelog generation in the initial production adapter and retain Workspace Tools changelog ownership. Keep a Changelog conversion needs its own tested implementation.

The first production migration should be limited to stable bump planning and manifest edits in workspace-prepare-release, with existing mode resolution retained for exact and prerelease requests. Published-baseline reconciliation must be tested separately, including ahead-of-tag versions, first releases, and mixed dependency graphs. Lockfile generation remains an npm operation and has not been exercised by this fixture.
