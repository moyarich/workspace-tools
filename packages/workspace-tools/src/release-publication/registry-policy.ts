import type { PublicationTarget } from "./publication.ts";
import {
  selectRegistryEntries,
  requireRegistryUrl,
} from "./registry-selection.ts";

interface RegistryEntry {
  backend?: string;
  url?: string;
  enabled?: boolean;
  required?: boolean;
  query?: PublicationTarget["query"];
  "publish-mode"?: string;
  "token-source"?: string;
}

/**
 * Registry configuration document with named publication destinations and optional installation defaults.
 */
export interface RegistryDocument {
  /** Registry entries keyed by unique alias. */
  registries?: Record<string, RegistryEntry>;
  /** Optional default registry for package installation. */
  "install-registry"?: string;
  /** Optional scope used for package installation. */
  "install-scope"?: string;
}

/**
 * Merge default and caller registry settings into one publication policy.
 * @param defaults - Default registry configuration.
 * @param overrides - Caller overrides merged by registry alias.
 * @param selection - Registry alias or all enabled registries.
 * @param urlOverride - Optional HTTPS endpoint override for a single-destination policy.
 * @returns Selected targets, all required enabled targets, and installation registry and scope.
 * @throws Error for invalid mappings, aliases, URLs, flags, publish modes, or disabled selections.
 * @remarks Required destinations default to enabled registries unless explicitly marked optional.
 */
export function resolveRegistryPolicy(
  defaults: RegistryDocument,
  overrides: RegistryDocument,
  selection: string,
  urlOverride = "",
) {
  const { enabled, selected, required } = selectRegistryEntries(
    "npm",
    defaults?.registries,
    overrides.registries ?? {},
    selection,
  );
  if (urlOverride && selected.length !== 1)
    throw Error("URL override requires a single registry");
  if (urlOverride && enabled.length > 1)
    throw Error(
      "Registry URL override requires repository registry configuration for multi-destination releases",
    );
  const allTargets = enabled.map(([alias, entry]): PublicationTarget => {
    const value = requireRegistryUrl(urlOverride || entry.url || "", alias);
    if (
      !["staged", "direct"].some(
        (mode) => mode === (entry["publish-mode"] ?? "direct"),
      )
    )
      throw Error("Invalid publish mode for " + alias);
    const backend = entry.backend ?? "custom";
    if (typeof backend !== "string" || !/^[a-z][a-z0-9_-]*$/.test(backend))
      throw Error("Invalid backend for " + alias);
    return {
      alias,
      registry: backend,
      url: value,
      query: (entry.query ?? {}) as PublicationTarget["query"],
      tokenSource: (entry["token-source"] ??
        "custom-registry-token") as PublicationTarget["tokenSource"],
    };
  });
  const targets = allTargets.filter((target) =>
    selected.some(([alias]) => alias === target.alias),
  );
  if (!targets.length) throw Error("Selected registry is disabled");
  return {
    targets,
    requiredTargets: allTargets.filter((target) =>
      required.some(([alias]) => alias === target.alias),
    ),
    installRegistry:
      overrides["install-registry"] ?? defaults["install-registry"] ?? "",
    installScope: overrides["install-scope"] ?? defaults["install-scope"] ?? "",
  };
}
