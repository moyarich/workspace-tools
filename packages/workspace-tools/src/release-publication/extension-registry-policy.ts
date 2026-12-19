import {
  selectRegistryEntries,
  requireRegistryUrl,
} from "./registry-selection.ts";

/** Resolve extension registry aliases while preserving artifact-specific override restrictions. */
export function resolveExtensionRegistries(
  type: "vscode" | "browser",
  defaults: unknown,
  overrides: unknown,
  selection: string,
) {
  const {
    entries: configured,
    selected,
    required,
  } = selectRegistryEntries(type, defaults, overrides, selection);
  for (const [alias, entry] of configured) {
    if (type === "vscode") {
      requireRegistryUrl(entry.url, alias);
      if (
        typeof entry.backend !== "string" ||
        typeof entry["publish-command"] !== "string" ||
        typeof entry["token-source"] !== "string" ||
        !/^[A-Za-z_][A-Za-z0-9_]*$/.test(entry["token-source"]) ||
        typeof entry["token-env"] !== "string" ||
        !/^[A-Z][A-Z0-9_]*$/.test(entry["token-env"])
      )
        throw Error("Invalid registry publication configuration: " + alias);
    }
  }
  return {
    aliases: [...configured.keys()],
    selected: selected.map(([alias]) => alias),
    required: required.map(([alias]) => alias),
    targets: selected.map(([alias, entry]) => ({ ...entry, alias })),
    requiredTargets: required.map(([alias, entry]) => ({ ...entry, alias })),
  };
}
