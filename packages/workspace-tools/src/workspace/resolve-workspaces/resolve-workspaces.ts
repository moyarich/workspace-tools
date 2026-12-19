import type { Manifest } from "./workspace-rules.js";
import {
  declaredWorkspacePatterns,
  workspaceManifestFiles,
} from "../discovery.js";
import { resolveWorkspaceManifests } from "./resolve-manifests.js";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const read = async (file: string): Promise<Manifest> =>
  JSON.parse(await readFile(file, "utf8")) as Manifest;
const slash = (value: string) => value.split(path.sep).join("/");
export async function resolveWorkspaces({
  cwd = process.cwd(),
  packageSelector = "all",
  range = "caret",
  write = false,
  output = "resolve-workspaces.json",
}: {
  cwd?: string;
  packageSelector?: string;
  range?: string;
  write?: boolean;
  output?: string;
} = {}) {
  if (!["caret", "exact", "tilde"].includes(range))
    throw new Error("Invalid range: " + range);
  const root = path.resolve(cwd);
  const patterns = declaredWorkspacePatterns(root);
  if (!patterns) throw new Error("No npm workspaces declared");
  const all = await Promise.all(
    workspaceManifestFiles(root, patterns).map(async (file) => ({
      directory: slash(path.relative(root, path.dirname(file))),
      absolute: path.dirname(file),
      pkg: await read(file),
    })),
  );
  const { result, graph, batches } = resolveWorkspaceManifests(
    all,
    packageSelector,
    range,
  );
  if (write) {
    // Write only after validation completes.
    for (const item of result)
      if (item.changes.length)
        await writeFile(
          path.join(item.absolute, "package.json"),
          JSON.stringify(item.manifest, null, 2) + "\n",
        );
  }
  const report = {
    valid: true,
    selector: packageSelector,
    range,
    modified: write,
    summary: {
      workspaces: result.length,
      publishable: graph.length,
      dependenciesResolved: result.reduce((n, p) => n + p.changes.length, 0),
      batches: batches.length,
    },
    packages: result.map(
      ({
        name,
        version,
        directory,
        private: isPrivate,
        publishable,
        dependencies,
        changes,
      }) => ({
        name,
        version,
        directory,
        private: isPrivate,
        publishable,
        dependencies,
        changes,
      }),
    ),
    publish: {
      order: batches.flat(),
      batches: batches.map((packages, level) => ({ level, packages })),
    },
  };
  if (output) {
    const destination = path.resolve(root, output);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, JSON.stringify(report, null, 2) + "\n");
  }
  return report;
}
