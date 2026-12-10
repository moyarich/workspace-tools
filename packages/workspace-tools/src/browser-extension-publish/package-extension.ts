/** ZIP packaging service for browser extension distribution. */
import {
  readFileSync,
  mkdirSync,
  existsSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { resolve, join, dirname } from "node:path";
import { zipSync } from "fflate";
import process from "node:process";
import { safeBrowserDirectory } from "./manifest.js";

/** Package an extension directory as a ZIP without external executables. */
export function packageExtension(
  buildDirectory: string,
  destination = "extension.zip",
): string {
  const directory = safeBrowserDirectory(buildDirectory);
  readFileSync(join(directory, "manifest.json"));
  const output = resolve(process.cwd(), destination);
  if (existsSync(output)) throw new Error("Output already exists: " + output);
  const entries: Record<string, Uint8Array> = Object.create(null);
  function collect(dir: string, prefix = "") {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      const name = prefix + entry.name;
      if (entry.isDirectory()) {
        entries[name + "/"] = new Uint8Array();
        collect(file, name + "/");
      } else if (entry.isFile()) {
        entries[name] = readFileSync(file);
      } else {
        throw new Error("Unsupported extension entry: " + name);
      }
    }
  }
  collect(directory);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, zipSync(entries), { flag: "wx" });
  return output;
}
