import { expect, test } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { packageExtension } from "../../src/browser-extension-publish/package-extension.ts";

test("packages nested extension files with portable ZIP paths", () => {
  const root = mkdtempSync(join(process.cwd(), "extension-test-"));
  try {
    const build = join(root, "build");
    mkdirSync(join(build, "assets"), { recursive: true });
    const manifest = JSON.stringify({
      name: "Example",
      version: "1.0.0",
      manifest_version: 3,
    });
    writeFileSync(join(build, "manifest.json"), manifest);
    writeFileSync(join(build, "assets", "script.js"), "export {};");
    const output = join(root, "extension.zip");
    expect(packageExtension(build, output)).toBe(output);
    const entries = unzipSync(readFileSync(output));
    expect(strFromU8(entries["manifest.json"])).toBe(manifest);
    expect(strFromU8(entries["assets/script.js"])).toBe("export {};");
    expect(() => packageExtension(build, output)).toThrow(
      "Output already exists",
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
