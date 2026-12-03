# Changesets release-engine evaluation

The programmatic APIs can assemble an in-memory release plan and apply it without a `.changeset` directory. The fixture runs in a disposable workspace and deliberately disables native changelog generation.

## Observed policy differences

For a minor release of a core package at 0.1.0:

| Package | Workspace Tools | Changesets |
| --- | --- | --- |
| Core | 0.2.0 | 0.2.0 |
| Incompatible addon | 0.2.0 | 0.1.1 |
| Transitive consumer | 0.2.0 | 0.1.1 |
| Development-only dependent | 0.2.0 | 0.1.0 |
| Compatible dependent | Unchanged | Unchanged |
| Private playground | Unchanged | 0.0.0 |

Changesets reports the development-only dependent and private playground in its plan even though their versions do not change. The application reports the private manifest as touched, but the fixture verifies its contents remain identical. A production adapter must distinguish versioned releases from dependency-only edits and validate actual file differences.

Repeating the same minor request against the updated core manifest yields 0.3.0. Normalizing the input version to the original baseline yields 0.2.0. This demonstrates the need for published-baseline reconciliation; it does not establish full idempotency for arbitrary dependency graphs.

## Adoption boundaries

Retain package selection, published-release lookup, exact and prerelease policies, release identity, lockfile synchronization and publishing in Workspace Tools. Evaluate replacing the stable bump propagation and manifest application in `prepare-release.ts` first. Keep curated changelog handling separate until native formatting and historical preservation are verified.

Run the evaluation through the dedicated Changesets self-test workflow. No production dependency or CLI behavior changes are introduced by this evaluation.
