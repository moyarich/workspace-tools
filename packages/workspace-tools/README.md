# @moyarich/workspace-tools

CLI utilities for npm workspaces: package discovery, dependency checks, lockfile maintenance, semantic-version resolution, release preparation, publishing, and GitHub issue dependency trees.

## Requirements

Node.js 24.11.0+ and npm 11+.

## Install

```sh
npm install --save-dev @moyarich/workspace-tools
```

## Upgrading to 0.3.0

Workspace Tools is independently versioned from reusable GitHub workflows. Workflow consumers do not need to install the CLI separately when using workflows that manage tooling setup. For direct CLI consumers, discovery JSON output now returns an object with `included`, `filtered` and `total`; migrate scripts that previously consumed a bare array to `.included`. See the [changelog](./CHANGELOG.md) for other upgrade notes.

## Combined automation CLI

The package includes the `workspace-tools` executable. Run `npm exec -- workspace-tools --help` after installation to discover its subcommands.

## Standalone development

This directory is an independent Node.js package. Copy it into a separate directory outside the monorepo, then run:

```sh
npm install
npm run build
npm test
npm pack
```

No Actions package or root distribution is required for the package build. GitHub Actions consume this package through its installed executables and public exports; no duplicate Workspace Tools bundle is required.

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
| `workspace-approved-release` | Validate an approved release plan                   |
| `workspace-check-jsdoc`      | Audit TypeScript documentation coverage             |
| `workspace-tools`            | Run combined automation commands                    |

Run any tool with `npm exec` or consult its `--help` output:

```sh
npm exec -- discover-packages --workspaces --json
npm exec -- workspace-release --package packages/example --mode bump --version patch --dry-run
npm exec -- workspace-publish --package packages/example --dry-run
npm exec -- issue-dependency-tree --help
```

Publishing to public npm is the default; GitHub Packages and custom HTTPS registries are supported with explicit configuration.

## Prepare workspace releases

Run from the workspace root with the updated package installed. `workspace-prepare-release` plans versions, internal dependency updates and optional release notes without publishing, tagging, or creating GitHub releases.

### Quick start

```sh
# Preview changed publishable packages
npm exec -- workspace-prepare-release --package all

# Preview a specific package's minor release
npm exec -- workspace-prepare-release --package @example/core --version-mode bump --version-bump minor

# Apply versions and dependency updates, export the release plan
npm exec -- workspace-prepare-release --package all --write --manifest release-manifest.json

# Generate release notes from Git without repository file changes
npm exec -- workspace-prepare-release --package all --changelog-from-git --changelog-output stdout

# Apply version changes while returning notes as JSON, not writing changelogs
npm exec -- workspace-prepare-release --package all --changelog-from-git --changelog-output json --write

# Finalize physical changelogs from existing Unreleased and dependency notes
npm exec -- workspace-prepare-release --package all --changelog --write

# Include Git notes when writing physical changelogs
npm exec -- workspace-prepare-release --package all --changelog-from-git --write
```

Replace `@example/core` with a real workspace package.

### CLI reference

| Option                        | Values / behavior                                                       |
| ----------------------------- | ----------------------------------------------------------------------- |
| `--package <selector>`        | Required: all, package name, directory or directory basename            |
| `--version-mode <mode>`       | auto (default), bump, package-json, exact                               |
| `--version-bump <bump>`       | patch (default), minor, major, prepatch, preminor, premajor, prerelease |
| `--initial-version <version>` | Initial version; default 0.1.0                                          |
| `--exact-version <version>`   | Target for exact mode                                                   |
| `--changesets-state <path>`   | Optional verified publication state and reviewed notes                  |
| `--changelog`                 | Finalize changelogs for planned releases                                |
| `--changelog-from-git`        | Add package-scoped Git commit notes; implies --changelog                |
| `--changelog-output <mode>`   | file (default), stdout, json                                            |
| `--manifest <path>`           | Export original release-plan JSON independently of output mode          |
| `--write`                     | Apply scheduled updates; otherwise preview                              |

```sh
npm exec -- workspace-prepare-release --help
```

### Changelog generation and output

Generation and persistence are separate. The default file mode does not enable changelog generation by itself; use a changelog flag or reviewed state entries. The stdout and json modes enable generation for all planned packages automatically.

| Mode   | Standard output                                 | With --write                                                       |
| ------ | ----------------------------------------------- | ------------------------------------------------------------------ |
| file   | Original JSON release plan                      | Apply manifest, dependency, lockfile and enabled changelog changes |
| stdout | Markdown release entries, with package headings | Apply manifest, dependency and lockfile changes only               |
| json   | Release plan plus structured changelogs array   | Apply manifest, dependency and lockfile changes only               |

Without `--write`, no package manifests, lockfile or changelog files are changed. An explicit `--manifest` still writes its requested output file. Changesets uses temporary files internally. Non-file modes read existing changelogs if present but never modify them. Markdown output contains only target release entries, not historical releases. JSON entries contain name, version, date, markdown and categorized notes.

Example JSON output excerpt:

```json
{
  "changelogs": [
    {
      "name": "@example/core",
      "version": "1.3.0",
      "date": "2026-12-03",
      "markdown": "## [1.3.0] - 2026-12-03\n\n### Added\n\n- Add public API.\n",
      "changelog": {
        "added": ["Add public API."]
      }
    }
  ]
}
```

Existing `## [Unreleased]` notes, reviewed notes and generated dependency notes are combined using Keep a Changelog categories. New release headings use the UTC preparation date, not the eventual publication date. Existing target entries remain authoritative, and historical sections are preserved. Empty releases or ambiguous/unsupported changelog structures fail validation rather than inventing notes.

Git notes use non-merge commit subjects scoped to the package since its verified published version tag. Full Git history and a matching ancestor tag are required for published packages; explicitly verified first releases use all reachable history. Feature and fix commits map to Added and Fixed; breaking changes and other relevant commits map to Changed. Routine docs, style, test, build, CI and chore Conventional Commits are excluded unless marked breaking. Changelog and lockfile-only changes are excluded by path. Review generated notes before publishing.

### Publication state

Workspace Tools discovers stable published versions through npm and respects package registry configuration. Registry failures never imply first publication. An explicit state file can supply verified versions, approved targets, unrelated pending packages and reviewed notes:

```json
{
  "publishedVersions": {
    "@example/core": "1.2.0",
    "@example/addon": "0.4.0",
    "@example/new-package": null
  },
  "approvedTargets": {
    "@example/core": "1.3.0"
  },
  "excludedPending": ["@example/addon"],
  "changelogs": {
    "@example/core": {
      "notes": "### Added\n\n- Add public API.",
      "links": {
        "repository": "https://github.com/example/workspace",
        "tag": "@example/core@1.3.0",
        "previousTag": "@example/core@1.2.0"
      }
    }
  }
}
```

```sh
npm exec -- workspace-prepare-release --package @example/core --version-mode bump --version-bump minor --changesets-state release-state.json
```

The values above are illustrative. If provided, publishedVersions must cover all eligible publishable packages; null means confirmed unpublished. Approved targets participate in planning. Unrelated ahead-of-published packages must be reviewed before applying changes; excludedPending acknowledges packages that may remain pending. Reviewed changelog entries must refer to packages in the release plan.

### Version-mode compatibility

Changesets is selected automatically for stable auto/bump planning and dependency propagation; no Changesets CLI or `.changeset` directory is required. Exact, package-json and prerelease requests retain the native resolver. Changelog flags and non-file output modes require stable auto/bump requests. Private packages remain protected. Existing release identity, tagging, publication and reusable workflows are unchanged.

## Further information

- [Package changelog](./CHANGELOG.md)
- [Documentation](https://github.com/moyarich/reusable-workflows/tree/main/docs)
- [Runnable examples](https://github.com/moyarich/reusable-workflows/tree/main/examples)
- [Repository and playground](https://github.com/moyarich/reusable-workflows)
- [Reusable GitHub workflows](https://github.com/moyarich/reusable-workflows) (maintained and released separately)

Licensed under MIT.

## Check JSDoc coverage

Audit TypeScript source functions, methods, callbacks and signatures for documentation. Missing entries include the filename, line and column. The command exits nonzero if documentation is missing.

```sh
npm exec -- workspace-check-jsdoc src
npm exec -- workspace-check-jsdoc packages --json --no-assert
```

Use `--no-assert` for report-only mode. The audit measures comment presence, not documentation quality.

## Programmatic API

The package publishes reusable feature modules with TypeScript declarations and JSDoc. Import a feature directly rather than calling its executable or importing repository source files.

```ts
import { findCanonicalRelease } from "@moyarich/workspace-tools/release-finalize/find-canonical-release";
import { planChangesetsRelease } from "@moyarich/workspace-tools/prepare-release/changesets-engine";
import { planNativeRelease } from "@moyarich/workspace-tools/prepare-release/prepare-release";
import { validateSchema } from "@moyarich/workspace-tools";
```

Command-only entry points remain executable commands. The public module paths are listed in the package exports map.
