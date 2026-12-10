import { Command } from "commander";
import { runCheckDistAction } from "./select.js";

/** Construct the check-dist command. */
export function createCheckDistCommand(): Command {
  return new Command("check-dist").action(() => runCheckDistAction());
}
