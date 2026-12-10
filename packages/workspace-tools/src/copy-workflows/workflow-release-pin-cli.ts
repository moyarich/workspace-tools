import { Argument, Command } from "commander";
import { executeGitHubApi } from "../github-api/transport.js";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  verifyWorkflowRelease,
  pinWorkflowReferences,
} from "./workflow-release-pin.ts";

/** Create the verified workflow release pin command. */
export function createWorkflowReleasePinCommand(): Command {
  return new Command("workflow-release-pin")
    .argument("<tag>")
    .argument("<directory>")
    .addArgument(
      new Argument("[mode]").choices(["preview", "write"]).default("preview"),
    )
    .action((tag: string, directory: string, mode: string) => {
      if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag))
        throw Error("Invalid repository release tag");
      const repo = "moyarich/reusable-workflows";
      const gh = (path: string) => JSON.parse(executeGitHubApi(["api", path]));
      const release = gh("repos/" + repo + "/releases/tags/" + tag);
      let object = gh("repos/" + repo + "/git/ref/tags/" + tag).object;
      for (let depth = 0; object.type === "tag" && depth < 8; depth++)
        object = gh("repos/" + repo + "/git/tags/" + object.sha).object;
      if (object.type !== "commit")
        throw Error("Release tag does not resolve to a commit");
      verifyWorkflowRelease(tag, release, object.sha);
      const changes = readdirSync(directory, { withFileTypes: true })
        .filter(
          (entry) =>
            entry.isFile() &&
            /\.ya?ml$/.test(entry.name) &&
            entry.name !== "pin-workflow-callers.yml",
        )
        .map((entry) => {
          const path = join(directory, entry.name);
          const before = readFileSync(path, "utf8");
          return { path, before, after: pinWorkflowReferences(before, tag) };
        })
        .filter((item) => item.before !== item.after);
      // Validate all rewritten references against the exact resolved release tree before writing.
      const tree = gh(
        "repos/" + repo + "/git/trees/" + object.sha + "?recursive=1",
      );
      if (tree.truncated || !Array.isArray(tree.tree))
        throw Error("Unable to verify complete release tree");
      const available = new Set<string>(
        tree.tree
          .filter((entry: { type: string }) => entry.type === "blob")
          .map((entry: { path: string }) => entry.path),
      );
      for (const item of changes) {
        for (const match of item.after.matchAll(
          /^\s*(?:-\s+)?uses:\s*[\x27"]?moyarich\/reusable-workflows\/([^\s@\x27"]+)@([^\s\x27"#]+)/gm,
        )) {
          if (match[2] !== tag) continue;
          const path = match[1];
          if (
            !available.has(path) &&
            !available.has(path + "/action.yml") &&
            !available.has(path + "/action.yaml")
          )
            throw Error(
              "Release " +
                tag +
                " is missing referenced workflow or action: " +
                path,
            );
        }
      }
      if (mode === "write")
        for (const item of changes) writeFileSync(item.path, item.after);
      console.log(
        JSON.stringify(
          {
            tag,
            commit: object.sha,
            mode,
            changed: changes.map((item) => item.path),
          },
          null,
          2,
        ),
      );
    });
}
