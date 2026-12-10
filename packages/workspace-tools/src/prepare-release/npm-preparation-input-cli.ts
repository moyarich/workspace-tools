import { Command } from "commander";
import { validateNpmPreparationInput } from "./npm-preparation-input.js";

/** Validate npm preparation inputs from the action environment. */
export function createNpmPreparationInputCommand(): Command {
  return new Command("npm-preparation-input").action(() => {
    const env = process.env;
    validateNpmPreparationInput(
      env.VERSION_MODE ?? "",
      env.VERSION_BUMP ?? "",
      env.EXACT_VERSION ?? "",
    );
  });
}
