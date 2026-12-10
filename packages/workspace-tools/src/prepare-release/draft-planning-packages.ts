import {
  workspaceDependencyNames,
  type WorkspacePackage,
} from "../workspace/workspace.ts";

/** Keep draft planning within the selected dependency-connected components. */
export function draftPlanningPackages(
  eligible: WorkspacePackage[],
  selected: WorkspacePackage[],
): WorkspacePackage[] {
  const included = new Set(selected.map((pkg) => pkg.manifest.name));
  const names = new Set(eligible.map((pkg) => pkg.manifest.name));
  let changed = true;
  while (changed) {
    changed = false;
    for (const { manifest } of eligible) {
      const dependencies = workspaceDependencyNames(manifest).filter((name) =>
        names.has(name),
      );
      if (
        !included.has(manifest.name) &&
        !dependencies.some((name) => included.has(name))
      )
        continue;
      for (const name of [manifest.name, ...dependencies]) {
        if (!included.has(name)) {
          included.add(name);
          changed = true;
        }
      }
    }
  }
  return eligible.filter((pkg) => included.has(pkg.manifest.name));
}
