import { test, expect } from "vitest";
import {
  artifactName,
  verifyArtifact,
  verifyNpmZip,
} from "../../src/release-publication/release-artifact.ts";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { zipSync, strToU8 } from "fflate";
import { create } from "tar";

test("canonical names distinguish artifact formats and browser variants", () => {
  expect(
    artifactName({ type: "npm", name: "@moya/pkg", version: "1.2.3" }),
  ).toBe("moya-pkg-1.2.3.tgz");
  expect(
    artifactName({ type: "vscode", name: "moya.extension", version: "1.2.3" }),
  ).toBe("moya.extension-1.2.3.vsix");
  expect(
    artifactName({
      type: "browser",
      name: "extension",
      version: "1.2.3",
      variant: "firefox",
    }),
  ).toBe("extension-1.2.3-firefox.zip");
  expect(() =>
    artifactName({ type: "unknown", name: "extension", version: "1.2.3" }),
  ).toThrow();
});
test("VSIX validation checks publisher, name, version and digest", () => {
  const dir = mkdtempSync(join(tmpdir(), "artifact-"));
  try {
    const file = join(dir, "test.vsix");
    writeFileSync(
      file,
      zipSync({
        "extension/package.json": strToU8(
          JSON.stringify({
            publisher: "moya",
            name: "extension",
            version: "1.2.3",
          }),
        ),
      }),
    );
    const identity = {
      type: "vscode",
      name: "moya.extension",
      version: "1.2.3",
    };
    const digest = verifyArtifact(file, identity);
    expect(verifyArtifact(file, identity, digest)).toBe(digest);
    expect(() =>
      verifyArtifact(file, { ...identity, name: "other.extension" }),
    ).toThrow();
    expect(() => verifyArtifact(file, identity, "sha256:bad")).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("npm archives and companion ZIPs validate without external commands", () => {
  const dir = mkdtempSync(join(tmpdir(), "npm-artifact-"));
  try {
    mkdirSync(join(dir, "package"));
    const manifest = JSON.stringify({ name: "example", version: "1.2.3" });
    writeFileSync(join(dir, "package", "package.json"), manifest);
    const tarball = join(dir, "test.tgz");
    create({ cwd: dir, file: tarball, gzip: true, sync: true }, ["package"]);
    const identity = { type: "npm", name: "example", version: "1.2.3" };
    const digest = verifyArtifact(tarball, identity);
    expect(verifyArtifact(tarball, identity, digest)).toBe(digest);
    const zip = join(dir, "test.zip");
    writeFileSync(zip, zipSync({ "package.json": strToU8(manifest) }));
    expect(() => verifyNpmZip(tarball, zip)).not.toThrow();
    writeFileSync(zip, zipSync({ "package.json": strToU8("wrong") }));
    expect(() => verifyNpmZip(tarball, zip)).toThrow();
    writeFileSync(
      zip,
      zipSync({
        "package.json": strToU8(manifest),
        "extra.txt": strToU8("unexpected"),
      }),
    );
    expect(() => verifyNpmZip(tarball, zip)).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
