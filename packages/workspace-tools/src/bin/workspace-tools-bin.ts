/** Executable entry for the workspace-tools package bin. */
import { createRootCliCommand } from "./cli-entries.js";

await createRootCliCommand().parseAsync();
