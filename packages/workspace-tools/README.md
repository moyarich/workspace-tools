# @moyarich/workspace-tools

CLI utilities for npm workspaces: package discovery, dependency checks, lockfile maintenance, semantic-version resolution, release preparation, publishing, and GitHub issue dependency trees.

## Requirements

Node.js 24+ and npm 11+.

## Install

```sh
npm install --save-dev @moyarich/workspace-tools
```

## Commands

| CLI                          | Purpose                                             |
| ---------------------------- | --------------------------------------------------- |
| `discover-packages`          | Discover packages and npm workspaces                |
| `workspace-dependency-check` | Check dependency versions and workspace consistency |
| `workspace-package-lock`     | Inspect or update a root npm lockfile               |
| `workspace-release`          | Resolve and prepare package releases                |
| `workspace-prepare-release`  | Prepare workspace versions and dependency ranges    |
| `workspace-release-identity` | Determine canonical release identities and versions |
| `sim-version-resolver`       | Preview semantic version changes                    |
| `workspace-publish`          | Validate and publish package artifacts              |
| `issue-dependency-tree`      | Inspect GitHub issue dependencies                   |

Run any tool with `npm exec` or consult its `--help` output:

```sh
npm exec -- discover-packages --workspaces --json
npm exec -- workspace-release --package packages/example --mode bump --version patch --dry-run
npm exec -- workspace-publish --package packages/example --dry-run
npm exec -- issue-dependency-tree --help
```

Publishing to public npm is the default; GitHub Packages and custom HTTPS registries are supported with explicit configuration.

## Prepare workspace releases

Preview release preparation without publishing or tagging:

```sh
npm exec -- workspace-prepare-release --package all --version-mode auto --engine changesets
```

Add `--write` to update manifests and synchronize the root npm lockfile. Use `--manifest <path>` to save the release selection. Changesets is used internally; there is no Changesets CLI or `.changeset` directory to maintain.

The opt-in engine reads stable published versions from npm, respecting configured registries. For an explicitly verified first release, supply `--changesets-state <path>` with `publishedVersions` mapping package names to stable versions or `null` (confirmed unpublished). Registry errors stop preparation rather than being interpreted as first releases. The state may also include `approvedTargets` for previously approved versions and `excludedPending` for unrelated pending packages. An optional `changelogs` mapping accepts reviewed Keep a Changelog notes and comparison-link context.

Use `--changelog` to finalize existing Unreleased notes and dependency notes for every planned package, or `--changelog-from-git` to additionally generate notes from package-scoped non-merge commits (implies `--changelog`). Both flags require the stable Changesets engine. New headings use the UTC preparation date. Git generation requires full history and matching published package tags (confirmed first releases use all history). Preview first; add `--write` to apply. Reviewed state-file notes remain supported.

### Changelog output destinations

```sh
npm exec -- workspace-prepare-release --package all --engine changesets --changelog-from-git --changelog-output stdout
npm exec -- workspace-prepare-release --package all --engine changesets --changelog-from-git --changelog-output json
npm exec -- workspace-prepare-release --package all --engine changesets --changelog-from-git --changelog-output file --write
```

`file` (default) preserves the normal JSON release plan and schedules changelog updates when generation is enabled; `--write` applies them. `stdout` emits only Markdown for the planned release entries, with a package heading for each. `json` emits the release plan plus a `changelogs` array with package name, version, date, Markdown, and categorized notes. Both non-file modes enable changelog generation and never update `CHANGELOG.md`, even with `--write` (which still applies version/dependency changes and updates the lockfile). Existing changelog notes are read if present. `--manifest` always exports the original release manifest schema independently of stdout formatting. Without `--write` and `--manifest`, no repository files are written.

Exact, package-json and prerelease modes retain the native resolver. The native engine remains the default.

## Further information

- [Package changelog](./CHANGELOG.md)
- [Documentation](https://github.com/moyarich/workspace-tools/tree/main/docs)
- [Runnable examples](https://github.com/moyarich/workspace-tools/tree/main/examples)
- [Repository and playground](https://github.com/moyarich/workspace-tools)
- [Reusable GitHub workflows](https://github.com/moyarich/reusable-workflows) (maintained and released separately)

Licensed under MIT.

## Check JSDoc coverage

Audit TypeScript source functions, methods, callbacks and signatures for documentation. Missing entries include the filename, line and column. The command exits nonzero if documentation is missing.

```sh
npm exec -- workspace-check-jsdoc src
npm exec -- workspace-check-jsdoc packages --json --no-assert
```

Use `--no-assert` for report-only mode. The audit measures comment presence, not documentation quality.
