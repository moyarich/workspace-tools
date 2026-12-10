import { expect, test } from "vitest";
import { planPublishedAssetBackfill } from "../../src/release-publication/release-artifact.ts";

const filename = "example-1.0.0.tgz";
const digest = "sha256:" + "a".repeat(64);
const mutable = { draft: false, immutable: false, assets: [] };
const asset = { id: 10, name: filename, state: "uploaded", digest };

test("published mutable releases permit a missing canonical asset", () => {
  expect(planPublishedAssetBackfill(mutable, filename, digest)).toEqual({
    action: "attach",
  });
});

test("existing verified assets are reusable even on immutable releases", () => {
  expect(
    planPublishedAssetBackfill(
      { ...mutable, immutable: true, assets: [asset] },
      filename,
      digest,
    ),
  ).toEqual({ action: "reuse", assetId: 10 });
});

test("never overwrites a canonical archive, even on mutable releases", () => {
  expect(() =>
    planPublishedAssetBackfill(
      {
        ...mutable,
        assets: [{ ...asset, digest: "sha256:" + "b".repeat(64) }],
      },
      filename,
      digest,
    ),
  ).toThrow();
  expect(() =>
    planPublishedAssetBackfill(
      { ...mutable, assets: [asset, asset] },
      filename,
      digest,
    ),
  ).toThrow();
  expect(() =>
    planPublishedAssetBackfill(
      { ...mutable, assets: [{ ...asset, state: "new" }] },
      filename,
      digest,
    ),
  ).toThrow();
});

test("missing assets on immutable or unknown releases fail closed", () => {
  for (const immutable of [true, undefined]) {
    expect(() =>
      planPublishedAssetBackfill({ ...mutable, immutable }, filename, digest),
    ).toThrow();
  }
  expect(() =>
    planPublishedAssetBackfill({ ...mutable, draft: true }, filename, digest),
  ).toThrow();
  expect(() =>
    planPublishedAssetBackfill(mutable, filename, "unverified"),
  ).toThrow();
});
