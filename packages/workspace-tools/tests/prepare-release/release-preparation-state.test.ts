import { expect, test } from "vitest";
import { parseReleasePreparationState } from "../../src/prepare-release/release-preparation-state.js";

test("preserves verified unpublished packages and absent publication state", () => {
  expect(parseReleasePreparationState({})).toEqual({});
  const value = {
    publishedVersions: { sample: null, other: "1.2.3" },
    approvedTargets: { sample: "0.1.0" },
    excludedPending: ["other"],
    changelogs: { sample: { notes: "reviewed" } },
  };
  expect(parseReleasePreparationState(value)).toEqual(value);
});

test.each([
  null,
  [],
  { publishedVersions: null },
  { publishedVersions: { sample: false } },
  { publishedVersions: { sample: "1.0.0-beta.1" } },
  { approvedTargets: { sample: "invalid" } },
  { excludedPending: "sample" },
  { changelogs: { sample: { notes: 42 } } },
  {
    changelogs: {
      sample: { links: { repository: "https://example.com", tag: "v1" } },
    },
  },
  { unknown: true },
])("rejects malformed preparation state: %j", (value) => {
  expect(() => parseReleasePreparationState(value)).toThrow();
});
