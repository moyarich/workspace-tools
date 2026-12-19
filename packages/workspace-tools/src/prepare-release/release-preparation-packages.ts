import { createGitCommand } from "../git/command.js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  workspacePackages,
  packageInfo,
  type WorkspacePackage,
} from "../workspace/workspace.js";
import { hasReleaseFileChanges } from "./release-package-selection.js";

/** Only release packages whose source changed since their latest package tag.
 * If no tag or git history is available, retain the first-release behavior.
 */
export function hasChangesSinceRelease(
  root: string,
  pkg: ReturnType<typeof packageInfo>,
): boolean {
  const directory = pkg.directory === "." ? "." : pkg.directory;
  const prefixes = [
    directory === "." ? pkg.manifest.name : directory,
    pkg.manifest.name,
  ];
  try {
    const tags = [
      ...new Set(
        prefixes.flatMap((prefix) =>
          createGitCommand(root)(["tag", "--list", `${prefix}@*`])
            .trim()
            .split("\n")
            .filter(Boolean),
        ),
      ),
    ];
    if (!tags.length) return true;
    const latest = createGitCommand(root)([
      "for-each-ref",
      "--sort=-creatordate",
      "--format=%(refname:short)",
      ...tags.map((tag) => `refs/tags/${tag}`),
    ])
      .trim()
      .split("\n")[0];
    if (!latest) return true;
    const files = createGitCommand(root)([
      "diff",
      "--name-only",
      latest,
      "--",
      directory,
    ])
      .trim()
      .split("\n")
      .filter(Boolean);
    return hasReleaseFileChanges(
      directory,
      files,
      (file) =>
        JSON.parse(
          createGitCommand(root, false)(["show", `${latest}:${file}`]),
        ),
      () => JSON.parse(readFileSync(pkg.file, "utf8")),
    );
  } catch {
    return true;
  }
}

/** Discover public packages, including a publishable root package. */
export function discoverReleasePreparationPackages(
  root: string,
): WorkspacePackage[] {
  const packages = workspacePackages(root).filter(
    (pkg) => pkg.manifest.private !== true,
  );
  const rootManifest = JSON.parse(
    readFileSync(resolve(root, "package.json"), "utf8"),
  );
  if (rootManifest.private !== true) packages.unshift(packageInfo(root, "."));
  return packages;
}

/** Select eligible packages by directory, name or basename; all optionally filters changed packages. */
export function selectReleasePreparationPackages(
  root: string,
  eligible: WorkspacePackage[],
  selector: string,
  changedOnly: boolean,
): WorkspacePackage[] {
  const selected =
    selector === "all"
      ? changedOnly
        ? eligible.filter((pkg) => hasChangesSinceRelease(root, pkg))
        : eligible
      : eligible.filter((pkg) =>
          [
            pkg.directory,
            pkg.manifest.name,
            pkg.directory.split("/").at(-1),
          ].includes(selector),
        );
  if (!selected.length && selector !== "all")
    throw new Error("No publishable package matches " + selector);
  return selected;
}
