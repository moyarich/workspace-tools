export type RegistryEntry = Record<string, unknown>;
export type RegistryKind = "npm" | "vscode" | "browser";

const mapping = (value: unknown): value is RegistryEntry =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Shared registry merge and selection rules, independent of publication backend. */
export function selectRegistryEntries(
  kind: RegistryKind,
  defaults: unknown,
  overrides: unknown,
  selection: string,
) {
  if (!mapping(defaults) || !mapping(overrides))
    throw Error("Registry definitions must be mappings");
  const entries = new Map<string, RegistryEntry>();
  for (const alias of new Set([
    ...Object.keys(defaults),
    ...Object.keys(overrides),
  ])) {
    const valid =
      kind === "npm" ? /^[a-zA-Z][a-zA-Z0-9_-]*$/ : /^[a-z][a-z0-9_-]*$/;
    if (!valid.test(alias) || alias === "all")
      throw Error("Invalid registry alias: " + alias);
    const base = Object.hasOwn(defaults, alias) ? defaults[alias] : {};
    const extra = Object.hasOwn(overrides, alias) ? overrides[alias] : {};
    if (!mapping(base) || !mapping(extra))
      throw Error("Invalid registry entry: " + alias);
    if (
      kind === "browser" &&
      (!Object.hasOwn(defaults, alias) ||
        Object.keys(extra).some(
          (key) => !["enabled", "required"].includes(key),
        ))
    )
      throw Error("Invalid browser registry override: " + alias);
    const entry = { ...base, ...extra };
    for (const flag of ["enabled", "required"]) {
      if (
        (kind === "browser" || Object.hasOwn(entry, flag)) &&
        typeof entry[flag] !== "boolean"
      )
        throw Error("Invalid enabled/required flags for " + alias);
    }
    entries.set(alias, entry);
  }
  const enabled = [...entries].filter(([, entry]) => entry.enabled !== false);
  const selected = enabled.filter(
    ([alias]) => selection === "all" || selection === alias,
  );
  if (!selected.length) {
    if (entries.has(selection))
      throw Error("Selected registry is disabled: " + selection);
    throw Error("Unknown registry selection: " + selection);
  }
  return {
    entries,
    enabled,
    selected,
    required: enabled.filter(([, entry]) => entry.required !== false),
  };
}

/** Parse credential-free HTTPS registry endpoints consistently across artifact types. */
export function requireRegistryUrl(value: unknown, alias: string): string {
  const url =
    typeof value === "string" && URL.canParse(value) ? new URL(value) : null;
  if (
    !url ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error("Invalid HTTPS registry URL for " + alias);
  return value as string;
}
