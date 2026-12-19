import { expect, test } from "vitest";
import { resolveRemoteRecoveryPackage } from "../../src/release-identity/remote-recovery-package.js";

const sha = "a".repeat(40);
const root = "repos/owner/repo";
const files = {
  "package.json": { name: "root", version: "1.0.0" },
  "libs/core/package.json": { name: "@scope/core", version: "2.0.0" },
};
function request(path: string): string {
  if (path === root + "/commits/feature%2Fx") return JSON.stringify({ sha });
  if (path === root + "/git/trees/" + sha + "?recursive=1")
    return JSON.stringify({
      truncated: false,
      tree: Object.keys(files).map((path) => ({
        path,
        type: "blob",
        mode: "100644",
      })),
    });
  for (const [name, manifest] of Object.entries(files)) {
    if (path === root + "/contents/" + name + "?ref=" + sha)
      return JSON.stringify({
        type: "file",
        path: name,
        encoding: "base64",
        content: Buffer.from(JSON.stringify(manifest)).toString("base64"),
      });
  }
  throw Error("Unexpected request: " + path);
}

test("resolves root, arbitrary directory and scoped name at one pinned commit", () => {
  expect(
    resolveRemoteRecoveryPackage("owner/repo", "feature/x", ".", request).name,
  ).toBe("root");
  for (const selector of ["libs/core", "@scope/core"]) {
    expect(
      resolveRemoteRecoveryPackage(
        "owner/repo",
        "feature/x",
        selector,
        request,
      ),
    ).toMatchObject({
      name: "@scope/core",
      directory: "libs/core",
      version: "2.0.0",
    });
  }
});
test("rejects truncated trees and unsafe selectors", () => {
  expect(() =>
    resolveRemoteRecoveryPackage("owner/repo", "feature/x", ".", (path) =>
      path.includes("/git/trees/")
        ? '{"truncated":true,"tree":[]}'
        : request(path),
    ),
  ).toThrow("truncated");
  expect(() =>
    resolveRemoteRecoveryPackage("owner/repo", "feature/x", "../core", request),
  ).toThrow("selector");
});
