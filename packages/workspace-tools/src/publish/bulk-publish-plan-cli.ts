import { Command } from "commander";
import { appendFileSync } from "node:fs";
import { planBulkPublish } from "./bulk-publish-plan.ts";

/** Create the dependency-ordered bulk publication planning command. */
export function createBulkPublishPlanCommand(): Command {
  return new Command("bulk-publish-plan")
    .description("Plan dependency-ordered npm publication batches")
    .action(() => {
      const { PACKAGES_JSON, SELECTOR, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } =
        process.env;
      if (!GITHUB_OUTPUT || !GITHUB_STEP_SUMMARY)
        throw Error("Expected GitHub Actions output paths");
      const stages = planBulkPublish(
        process.cwd(),
        JSON.parse(PACKAGES_JSON ?? "{}").included,
        SELECTOR ?? "all",
      );
      const maxStages = 8;
      if (stages.length > maxStages)
        throw Error(
          `Dependency graph has ${stages.length} levels; bulk workflow supports ${maxStages}. Extend staged jobs before publishing.`,
        );
      const count = stages.reduce((total, stage) => total + stage.length, 0);
      const outputs = [`count=${count}`, `depth=${stages.length}`];
      for (let stage = 0; stage < maxStages; stage++)
        outputs.push(
          `level-${stage}=${JSON.stringify({ include: stages[stage] ?? [] })}`,
        );
      appendFileSync(GITHUB_OUTPUT, outputs.join("\n") + "\n");
      appendFileSync(
        GITHUB_STEP_SUMMARY,
        [
          "# npm publish dependency plan",
          "",
          `Selected ${count} package(s) in ${stages.length} stage(s).`,
          "",
          ...stages.flatMap((stage, index) => [
            `Stage ${index + 1}: ${stage.map(({ name }) => name).join(", ")}`,
            "",
          ]),
        ].join("\n"),
      );
    });
}
