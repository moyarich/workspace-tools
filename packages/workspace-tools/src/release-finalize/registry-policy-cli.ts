import { Command } from "commander";
import { requireActionEnvironment } from "../github-actions/environment.js";
import { serializeActionOutputs } from "../github-actions/outputs.js";
import { appendFileSync } from "node:fs";
import { loadRegistryPolicy } from "../release-publication/load-registry-policy.js";

/** Create the registry policy command. */
export function createRegistryPolicyCommand(): Command {
  return new Command("registry-policy")
    .description("Resolve npm registry policy from YAML")
    .argument("<defaults>", "Default registry policy file")
    .action((defaults: string) => {
      const { CONFIG_FILE, SELECTION, URL_OVERRIDE } = process.env;
      const { targets, requiredTargets, installRegistry, installScope } =
        loadRegistryPolicy(defaults, CONFIG_FILE, SELECTION, URL_OVERRIDE);
      const single = targets.length === 1 ? targets[0] : null;
      const envPath = requireActionEnvironment(process.env, "GITHUB_ENV");
      const outputPath = requireActionEnvironment(process.env, "GITHUB_OUTPUT");
      const environment = serializeActionOutputs({
        REGISTRIES_JSON: JSON.stringify(targets),
        INSTALL_REGISTRY_URL: installRegistry,
        INSTALL_REGISTRY_SCOPE: installScope,
        EFFECTIVE_REGISTRY: single?.registry ?? "all",
        EFFECTIVE_REGISTRY_URL: single?.url ?? "",
      });
      const outputs = serializeActionOutputs({
        "targets-json": JSON.stringify(targets),
        "required-targets-json": JSON.stringify(requiredTargets),
      });
      appendFileSync(envPath, environment);
      appendFileSync(outputPath, outputs);
      console.log(
        "Registry configuration selected: " +
          targets.map(({ alias }) => alias).join(", "),
      );
    });
}
