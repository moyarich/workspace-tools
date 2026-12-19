import { Command } from "commander";
import { planWorkspaceBuildDependencies } from "./plan-workspace-build-dependencies.js";

/** Create the workspace prerequisite build planning command. */
export function createWorkspaceBuildDependenciesCommand(): Command {
  return new Command("workspace-build-dependencies")
    .description(
      "Print local workspace build prerequisites in dependency order",
    )
    .argument("<package>")
    .action((selected: string) => {
      for (const name of planWorkspaceBuildDependencies(
        process.cwd(),
        selected,
      ))
        process.stdout.write(name + "\n");
    });
}
