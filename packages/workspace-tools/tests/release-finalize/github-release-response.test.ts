import { expect, test } from "vitest";
import {
  validateGitHubReleaseRecord,
  validateGitHubReleaseAsset,
  validateStagedReleaseRecord,
} from "../../src/release-finalize/github-release-response.js";

const record = {
  id: 1,
  tag_name: "pkg@1.0.0",
  draft: true,
  html_url: "https://github.com/owner/repo/releases/1",
  assets: [],
};
test("validates minimal and staged records without dropping API metadata", () => {
  expect(validateGitHubReleaseRecord(record)).toBe(record);
  expect(validateStagedReleaseRecord(record, 1)).toBe(record);
  expect(() => validateStagedReleaseRecord(record, 2)).toThrow(
    "Invalid staged release response",
  );
  expect(() =>
    validateStagedReleaseRecord({ ...record, assets: null }),
  ).toThrow();
});
test("rejects malformed assets and duplicate identities", () => {
  const asset = { id: 2, name: "pkg.tgz", state: "uploaded", size: 10 };
  expect(validateGitHubReleaseAsset(asset)).toBe(asset);
  expect(() => validateGitHubReleaseAsset({ ...asset, size: -1 })).toThrow();
  expect(() =>
    validateStagedReleaseRecord({ ...record, assets: [asset, asset] }),
  ).toThrow("Duplicate GitHub release asset ID");
});
