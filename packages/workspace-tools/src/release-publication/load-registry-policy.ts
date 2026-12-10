import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { resolveRegistryPolicy } from "./registry-policy.js";

/** Load registry policy from default and optional override YAML files. */
export function loadRegistryPolicy(
  defaultPath: string,
  overridePath = "",
  selection = "all",
  urlOverride = "",
) {
  return resolveRegistryPolicy(
    parse(readFileSync(defaultPath, "utf8")),
    overridePath ? parse(readFileSync(overridePath, "utf8")) : {},
    selection,
    urlOverride,
  );
}
