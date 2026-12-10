# Changelog

All notable user-facing changes to the installable `@moyarich/workspace-tools` package are documented in this file.

Reusable GitHub workflows and standalone actions are released separately from `moyarich/reusable-workflows`.

## [0.3.0] - 2026-12-06

### Breaking changes

- `discover-packages --json` and `--pretty-json` now return an object with `included`, `filtered`, and `total`. Update scripts that previously expected a package array to read `.included`.
- Requires Node.js 24.11.0 or newer. Install optional npm dependencies to enable the JSDoc checker's native parser.

### Added

- **Release preparation:** Use `workspace-prepare-release` to preview or prepare stable releases across workspaces, automatically select changed packages, and update affected internal dependency ranges. No separate Changesets installation or configuration is required.
- **Release planning reports:** Export a proposed release manifest with `--manifest <path>` and inspect publication baselines, selection reasons, and pending releases with `--report <path>`. Changes are applied only with `--write`.
- **Explicit publication state:** Use `--changesets-state <path>` to provide verified published versions, approved targets, excluded packages, and reviewed release notes. A null published version represents a verified first release.
- **Changelog generation:** Use `--changelog` to finalize release notes and `--changelog-from-git` to include package-scoped commit subjects. Use `--changelog-output stdout` or `json` to generate notes without writing changelog files.
- **Approved release planning:** Use `workspace-approved-release` to verify selected package identities, versions, and the reviewed commit, and produce dependency-ordered publication stages without publishing.
- **Package discovery:** View included and excluded packages with filtering reasons. Discover public packages without requiring `publishConfig`, or enable strict filtering with `--require-publish-config`.
- **Release targets:** Discover repository, npm package, VS Code extension, and browser extension release targets independently.
- **Unified CLI:** Run `workspace-tools --help` to discover schema validation, source selection, release validation, browser extension publishing, workflow copying, and workflow synchronization commands.
- **JSDoc coverage:** Use `workspace-check-jsdoc src` to identify undocumented TypeScript declarations with source locations. Use `--json --no-assert` for machine-readable reporting without enforcing coverage.
- **Programmatic API:** Import compiled Workspace Tools functions and TypeScript types directly from the npm package. JSON schemas are available through `@moyarich/workspace-tools/schemas/*`.

### Changed

- Existing executable names remain available alongside `workspace-prepare-release`, `workspace-approved-release`, `workspace-check-jsdoc`, and `workspace-tools`.
- Release preparation reconciles verified registry versions before applying changes and requires review of unresolved pending releases.
- Archive validation and browser extension packaging no longer require external ZIP, tar, or Python commands for the supported operations.
- Public APIs include typed release planning, discovery, identity, publication verification, and schema validation results.

### Fixed

- Prevent automatic version resolution from rolling back the version declared in a package manifest.
- Include unchanged publishable packages when explicitly selecting `package-json` or `exact` version modes.
- Preserve compatible internal dependency ranges and avoid unnecessary manifest or lockfile changes, including for private workspace roots.
- Restore original manifests, changelogs, and lockfiles if release preparation fails during lockfile regeneration.
- Recognize existing GitHub release drafts with temporary `untagged-*` identifiers and reject ambiguous or conflicting release identities.
- Verify npm archive checksums before finalizing releases and reject malformed or conflicting publication metadata.
- Preserve release notes and assets while required registry publication checks remain pending.
- Verify historical package contents, including packages that require packaging lifecycle scripts to reproduce their published artifacts.
- Reject unexpected or duplicate entries when validating companion ZIP archives.

## [0.2.1] - 2026-10-13

### Release version resolution

- **Automatic package-scoped versions** — Use `workspace-release-identity resolve-versions --mode auto` to derive the next patch version from each package's latest stable Git tag. When no stable tag exists, use the configurable initial version (default `0.1.0`).
- **Shared version modes** — Resolve `auto`, `bump`, `package-json`, and `exact` consistently for one or more selected workspaces, with JSON output for CI and reusable workflows.
- **SemVer safeguards** — Validate current and resolved versions, detect invalid selections, and support stable and prerelease increments.

### Publishing

- **Custom HTTPS registries** — Publish to a custom registry with `workspace-publish --registry custom --registry-url <https-url>`, using `_CUSTOM_REGISTRY_TOKEN` for authenticated publication. Existing npm and GitHub Packages destinations remain available.

## [0.2.0]

### Breaking changes

- **Named package and directory selectors** — Use `--package <name-or-directory>` with `workspace-release`, `workspace-publish`, `workspace-dependency-check`, and `workspace-release-identity`, and `--directory <path>` with `discover-packages`. Positional package and directory selectors are no longer supported.
- **Explicit release version options** — Select versions with `workspace-release --mode bump --version minor`, `--mode exact --version 0.2.0`, or `--mode package-json`. The previous positional version syntax is no longer supported.

### Interactive commands

- **Guided package selection** — Release, publish, and dependency-check commands can prompt for missing choices when run in an interactive terminal. Larger package lists support searchable selection with `fzf`.
- **Predictable automation** — Commands do not prompt in CI, non-interactive terminals, or JSON mode. Use named options to make scripted invocations unambiguous.

### Publishing

- **Public npm as the default registry** — `workspace-publish` publishes to npm by default. Continue to select GitHub Packages or both registries explicitly with `--registry`.

### Semantic versioning

- **`sim-version-resolver`** — Resolve the next semantic version without changing files or publishing a package. Choose a `bump`, `package-json`, or `exact` version mode, with support for major, minor, patch, and prerelease increments.
- **Machine-readable version results** — Use `sim-version-resolver --json` to retrieve the current and resolved versions for scripts and other tooling. Resolve from an explicit version or a selected package manifest.
- **Preview release versions independently** — Use `workspace-release --resolve-only` to see the selected package version without running release checks or making changes. Supports JSON output.
- **Support initial-development versions** — Minor increments preserve major version zero, so packages can progress from `0.1.0` to `0.2.0` and `0.3.0` before their first stable major release.
- **Correct version bumps with build metadata** — Resolve SemVer increments correctly when the current version includes build metadata.

### Release recovery

- **Resolve historical release sources** — `workspace-release-identity restore-source` resolves a commit, Git tag, GitHub Actions run, workflow artifact, or supported GitHub URL to the commit used for a release recovery. Use `--repository <owner/name>` to identify the repository and `--json` or `--pretty-json` for machine-readable results.
- **Verify published artifact equivalence** — `workspace-release-identity restore-equivalence` compares a package built from a selected historical commit with published package contents from one or more registries. Results identify matching registries and report file-level differences when packages do not match, with text or JSON output.

## [0.1.1]

### Publishing

- **Reuse canonical package artifacts** — `workspace-publish --artifact-file <file>` can publish an existing npm package tarball instead of rebuilding the package from the current checkout.
- **Validate reused artifacts before publishing** — Existing tarballs must contain a readable `package/package.json` whose package name and version match the selected workspace package.
- **Preserve identical package bytes across registries** — A previously created canonical tarball can be reused for later registry publication, allowing GitHub Packages and npm to receive the same package artifact even when they are published at different times.

### Fixed

- **Root package version bumps** — `workspace-release` now bumps the repository root package without incorrectly passing it to npm as a workspace member.

## [0.1.0] - Initial Release

### Workspace discovery and dependency tooling

- **`discover-packages`** — Discover root, workspace, or direct-child packages with filtering and JSON output.
- **`workspace-dependency-check`** — Check external dependencies for outdated versions and detect internal workspace version mismatches.
- **`workspace-package-lock`** — Review or recreate the root npm lockfile, with dry-run and commit modes.

### Releases and publishing

- **`workspace-release-identity`** — Resolve canonical package versions, Git tags, and GitHub Release names.
- **`workspace-release`** — Preview or prepare package releases using semantic bumps, exact versions, or the version already present in `package.json`.
- **`workspace-publish`** — Validate and publish workspace packages with registry, distribution-tag, access, dependency, artifact, dry-run, and Git tag verification controls.

### Issue dependencies

- **`issue-dependency-tree`** — Inspect native GitHub issue dependencies from the terminal, select roots explicitly or interactively with optional `fzf` multi-select, and emit Markdown or JSON output.
