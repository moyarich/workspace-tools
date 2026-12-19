import { Argument, Command } from "commander";
import { readFileSync, appendFileSync, realpathSync } from "node:fs";
import { resolve, relative, isAbsolute, sep } from "node:path";
import { parse } from "yaml";
import { resolveExtensionRegistries } from "./extension-registry-policy.ts";

/** Create the extension registry policy command. */
export function createExtensionRegistryPolicyCommand(): Command {
  return new Command("extension-registry-policy")
    .description("Resolve browser or VS Code extension registry policy")
    .addArgument(new Argument("<type>").choices(["browser", "vscode"]))
    .argument("<defaults-file>", "Default registry policy YAML file")
    .action((type: "browser" | "vscode", defaultsFile: string) => {
      const env = process.env;
      const file = env.REGISTRIES_FILE || "";
      if (
        file &&
        (isAbsolute(file) ||
          file.includes("\\") ||
          file.split("/").includes(".."))
      )
        throw Error("Invalid registries-file path");
      if (file) {
        const path = relative(realpathSync("."), realpathSync(resolve(file)));
        if (path === ".." || path.startsWith(".." + sep) || isAbsolute(path))
          throw Error("Registry file outside repository");
      }
      const defaults = parse(readFileSync(defaultsFile, "utf8"));
      const overrides = file
        ? parse(readFileSync(file, "utf8"))
        : { registries: {} };
      const result = resolveExtensionRegistries(
        type,
        defaults?.registries,
        overrides?.registries ?? (type === "vscode" ? {} : undefined),
        env.REGISTRY_SELECTION || env.SELECTION || "all",
      );
      if (!env.GITHUB_OUTPUT || !env.GITHUB_STEP_SUMMARY)
        throw Error("Missing workflow outputs");
      const outputs =
        type === "vscode"
          ? {
              selected: result.selected.join(","),
              "targets-json": JSON.stringify(result.targets),
              "required-targets-json": JSON.stringify(result.requiredTargets),
            }
          : {
              chrome: String(result.selected.includes("chrome")),
              firefox: String(result.selected.includes("firefox")),
              "required-json": JSON.stringify(result.required),
              selected:
                result.selected.length === 2 ? "all" : result.selected[0],
            };
      appendFileSync(
        env.GITHUB_OUTPUT,
        Object.entries(outputs)
          .map(([k, v]) => k + "=" + v)
          .join("\n") + "\n",
      );
      appendFileSync(
        env.GITHUB_STEP_SUMMARY,
        "### Resolved extension registries\n\nSelected: " +
          result.selected.join(", ") +
          "\n\nRequired: " +
          result.required.join(", ") +
          "\n\nConfiguration: " +
          (file || "bundled defaults") +
          "\n",
      );
    });
}
