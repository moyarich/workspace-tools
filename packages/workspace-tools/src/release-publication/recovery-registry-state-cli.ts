import { Command } from "commander";
import {
  createRecoveryRegistryInspector,
  evaluateRecoveryRegistryEligibility,
} from "./recovery-registry-state.js";

/** Inspect registry state without mutating packages or releases. */
export function createRecoveryRegistryStateCommand(): Command {
  return new Command("recovery-registry-state")
    .argument("<name>")
    .argument("<version>")
    .action((name: string, version: string) => {
      const state = createRecoveryRegistryInspector(process.cwd())({
        name,
        version,
      });
      console.log(
        JSON.stringify({
          ...state,
          eligibility: evaluateRecoveryRegistryEligibility(state),
        }),
      );
    });
}
