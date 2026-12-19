import { Command } from "commander";
import { readFileSync } from "node:fs";
import { verifyRecoveryMutation } from "./recovery-mutation-guard.js";

/** Verify live release records supplied on stdin before recovery writes. */
export function createRecoveryMutationGuardCommand(): Command {
  return new Command("recovery-mutation-guard")
    .argument("<tag>")
    .argument("[expected-id]")
    .option("--require-draft")
    .action(
      (
        tag: string,
        expectedId: string | undefined,
        options: { requireDraft?: boolean },
      ) => {
        const records = JSON.parse(readFileSync(0, "utf8"));
        console.log(
          JSON.stringify(
            verifyRecoveryMutation(records, tag, {
              expectedId,
              requireDraft: options.requireDraft,
            }),
          ),
        );
      },
    );
}
