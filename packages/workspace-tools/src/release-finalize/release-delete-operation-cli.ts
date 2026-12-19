import { Argument, Command } from "commander";
import {
  createReleaseDeleteOperationApi,
  executeReleaseDelete,
  verifyReleaseDelete,
} from "./release-delete-operation.js";

/** Execute or independently verify guarded release deletion. */
export function createReleaseDeleteOperationCommand(): Command {
  return new Command("release-delete-operation")
    .addArgument(new Argument("<operation>").choices(["execute", "verify"]))
    .argument("<repository>")
    .argument("<tag>")
    .option("--release-id <id>", "Expected release ID", "")
    .option("--tag-sha <sha>", "Expected tag object SHA", "")
    .action(
      (
        operation: "execute" | "verify",
        repository: string,
        tag: string,
        options: { releaseId: string; tagSha: string },
      ) => {
        const api = createReleaseDeleteOperationApi(repository);
        if (operation === "execute")
          executeReleaseDelete(api, { tag, ...options });
        else verifyReleaseDelete(api, tag);
        console.log("deleted=true");
      },
    );
}
