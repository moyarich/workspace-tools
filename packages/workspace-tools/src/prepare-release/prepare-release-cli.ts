import { Command, Option } from "commander";
import { existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { prepareRelease, hasChangesSinceRelease } from "./prepare-release.ts";
import { planChangesetsRelease } from "./changesets-engine.mjs";
import { workspacePackages, packageInfo } from "../workspace/workspace.ts";
import { execFileSync } from "node:child_process";
const command = new Command("workspace-prepare-release")
  .requiredOption(
    "--package <selector>",
    "Publishable workspace name/directory or all",
  )
  .addOption(
    new Option("--version-mode <mode>")
      .choices(["auto", "bump", "package-json", "exact"])
      .default("auto"),
  )
  .addOption(
    new Option("--version-bump <bump>")
      .choices([
        "patch",
        "minor",
        "major",
        "prepatch",
        "preminor",
        "premajor",
        "prerelease",
      ])
      .default("patch"),
  )
  .option("--initial-version <version>", "Initial release version", "0.1.0")
  .option("--exact-version <version>", "Exact release version", "")
  .option("--write", "Write manifests and package-lock.json; otherwise preview")
  .option("--manifest <path>", "Write release manifest JSON")
  .addOption(new Option("--engine <engine>", "Release preparation engine").choices(["native", "changesets"]).default("native"))
  .option("--changesets-state <path>", "JSON containing verified publishedVersions and optional approvedTargets/excludedPending");
command.parse();
const values = command.opts();
const result = values.engine === "changesets" ? await prepareWithChangesets() : prepareRelease(
  process.cwd(),
  values.package,
  {
    mode: values.versionMode,
    bump: values.versionBump,
    initialVersion: values.initialVersion,
    exactVersion: values.exactVersion,
  },
  values.write === true,
);
if (values.manifest)
  writeFileSync(
    resolve(values.manifest),
    JSON.stringify(result, null, 2) + "\n",
  );
console.log(JSON.stringify(result, null, 2));

async function prepareWithChangesets() {
  if (!values.changesetsState) throw new Error("--changesets-state is required for the opt-in engine");
  const root = process.cwd();
  const state = JSON.parse(readFileSync(resolve(values.changesetsState), "utf8"));
  const eligible = workspacePackages(root).filter((p) => p.manifest.private !== true);
  const rootManifest = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
  if (rootManifest.private !== true) eligible.unshift(packageInfo(root, "."));
  const selected = values.package === "all" ? eligible.filter((p) => hasChangesSinceRelease(root, p)) : eligible.filter((p) => [p.directory, p.manifest.name, p.directory.split("/").at(-1)].includes(values.package));
  if (!selected.length && values.package !== "all") throw new Error("No publishable package matches " + values.package);
  if (!selected.length && !Object.keys(state.approvedTargets ?? {}).length) return { schemaVersion: 1, packages: [], changedFiles: [] };
  const plan = await planChangesetsRelease(root, eligible, selected, {
    mode: values.versionMode,
    bump: values.versionBump,
    publishedVersions: state.publishedVersions,
    approvedTargets: state.approvedTargets,
  });
  if (values.write) {
    const excluded = new Set(state.excludedPending ?? []);
    const unresolved = plan.pending.filter((name) => !excluded.has(name));
    if (unresolved.length) throw new Error("Review pending packages before writing: " + unresolved.join(", "));
    const lock = resolve(root, "package-lock.json");
    const originals = new Map(plan.updates.map(({ file }) => [file, readFileSync(file)]));
    const originalLock = existsSync(lock) ? readFileSync(lock) : null;
    try {
      for (const { file, content } of plan.updates) writeFileSync(file, content);
      if (plan.updates.length) execFileSync("npm", ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: root, stdio: ["ignore", "inherit", "inherit"] });
    } catch (error) {
      for (const [file, content] of originals) writeFileSync(file, content);
      if (originalLock) writeFileSync(lock, originalLock);
      else rmSync(lock, { force: true });
      throw error;
    }
  }
  return { schemaVersion: 1, packages: plan.packages, changedFiles: plan.updates.map((u) => u.file), pending: plan.pending };
}
