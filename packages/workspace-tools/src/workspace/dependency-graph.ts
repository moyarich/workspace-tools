/**
 * Return local roots and all reachable local dependencies, ignoring names absent from the graph.
 * @param roots - Starting package names.
 * @param dependencies - Lookup returning local edges, or undefined for external packages.
 * @returns Unique local package names in traversal order.
 */
export function dependencyClosure(
  roots: Iterable<string>,
  dependencies: (name: string) => readonly string[] | undefined,
): Set<string> {
  const selected = new Set<string>();
  function include(name: string) {
    if (selected.has(name)) return;
    const local = dependencies(name);
    if (!local) return;
    selected.add(name);
    for (const dependency of local) include(dependency);
  }
  for (const root of roots) include(root);
  return selected;
}

/**
 * Compute dependency-first levels using depth-first traversal.
 * @param dependencies - Local nodes and outgoing dependency names.
 * @param cycleMessage - Builds an error message for the node involved in a cycle.
 * @returns Map of node names to levels, with leaves at level zero and dependencies inserted before dependents.
 * @throws Error when a local dependency cycle is detected.
 */
export function dependencyLevels(
  dependencies: ReadonlyMap<string, readonly string[]>,
  cycleMessage: (name: string) => string,
): Map<string, number> {
  const levels = new Map<string, number>();
  const visiting = new Set<string>();
  function level(name: string): number {
    const known = levels.get(name);
    if (known !== undefined) return known;
    if (visiting.has(name)) throw Error(cycleMessage(name));
    visiting.add(name);
    let depth = 0;
    for (const dependency of dependencies.get(name) ?? []) {
      if (dependencies.has(dependency))
        depth = Math.max(depth, level(dependency) + 1);
    }
    visiting.delete(name);
    levels.set(name, depth);
    return depth;
  }
  for (const name of dependencies.keys()) level(name);
  return levels;
}
