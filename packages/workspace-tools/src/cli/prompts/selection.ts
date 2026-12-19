/** Interactive CLI prompting utilities. @module */
import { readFileSync } from "node:fs";
import { basename, dirname, relative, sep } from "node:path";
import {
  declaredWorkspacePatterns,
  workspaceManifestFiles,
} from "../../workspace/discovery.js";
import { spawnSync } from "node:child_process";
import { assertInteractive, chooseOne } from "./prompts.js";

/** Available root and declared workspace packages for interactive CLI selection. */
export function packageChoices(
  root = process.cwd(),
): { name: string; value: string }[] {
  const choices = [{ name: "Root package (.)", value: "." }];
  for (const file of workspaceManifestFiles(
    root,
    declaredWorkspacePatterns(root) ?? [],
  )) {
    const directory = relative(root, dirname(file)).split(sep).join("/");
    const pkg = JSON.parse(readFileSync(file, "utf8"));
    choices.push({
      name: `${pkg.name ?? basename(directory)} (${directory})`,
      value: directory,
    });
  }
  return choices;
}

export async function selectOne(
  choices: { name: string; value: string }[],
  message: string,
): Promise<string | undefined> {
  assertInteractive();
  if (!choices.length) return undefined;
  // Use a numbered menu for short lists, fzf for larger searchable collections.
  if (choices.length >= 8) {
    const probe = spawnSync("fzf", ["--version"], { stdio: "ignore" });
    if (!probe.error && probe.status === 0) {
      const result = spawnSync(
        "fzf",
        [
          "--prompt",
          message + "> ",
          "--delimiter=\t",
          "--with-nth=2..",
          "--exit-0",
        ],
        {
          input:
            choices.map((choice, i) => `${i}\t${choice.name}`).join("\n") +
            "\n",
          encoding: "utf8",
          stdio: ["pipe", "pipe", "inherit"],
        },
      );
      if (result.status === 1 || result.status === 130) return undefined;
      if (result.error || result.status !== 0)
        throw new Error(
          `fzf failed: ${result.error?.message ?? result.status}`,
        );
      const line = result.stdout.trim();
      if (!line) return undefined;
      const index = Number(line.split("\t", 1)[0]);
      if (!Number.isInteger(index) || index < 0 || index >= choices.length)
        throw new Error("Invalid fzf selection");
      return choices[index].value;
    }
  }
  return chooseOne(choices, message);
}
