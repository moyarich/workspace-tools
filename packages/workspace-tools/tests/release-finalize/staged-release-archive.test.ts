import { expect, test, vi } from "vitest";
import { verifyStagedReleaseArchive } from "../../src/release-finalize/staged-release-archive.js";
import type { Publication } from "../../src/release-publication/publication.js";

test("rejects mismatched downloaded archives before manifest verification", () => {
  const asset = {
    id: 1,
    name: "pkg-1.0.0.tgz",
    state: "uploaded",
    digest: "sha256:" + "a".repeat(64),
  };
  const info: Publication = {
    schemaVersion: 1,
    tag: "pkg@1.0.0",
    commit: "b".repeat(40),
    package: "pkg",
    version: "1.0.0",
    targets: [],
  };
  const download = vi.fn(() => Buffer.from("not an archive"));
  expect(() => verifyStagedReleaseArchive(asset, info, download)).toThrow(
    "Release archive digest mismatch",
  );
  expect(download).toHaveBeenCalledWith(asset);
});
