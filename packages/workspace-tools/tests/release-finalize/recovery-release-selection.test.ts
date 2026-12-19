import { expect, test } from "vitest";
import { selectRecoveryRelease } from "../../src/release-finalize/recovery-release-selection.js";

const release = { id: 1, tag_name: "core@1.0.0", draft: false };
test("selects a canonical release or a standalone tag", () => {
  expect(
    selectRecoveryRelease([[release]], [], release.tag_name, "exact"),
  ).toEqual({ matchedTag: release.tag_name, release });
  expect(
    selectRecoveryRelease([], [release.tag_name], release.tag_name, "exact"),
  ).toEqual({ matchedTag: release.tag_name, release: null });
});
test("rejects ambiguous records and missing exact tags", () => {
  expect(() =>
    selectRecoveryRelease(
      [release, { ...release, id: 2 }],
      [],
      release.tag_name,
      "exact",
    ),
  ).toThrow("Ambiguous");
  expect(() =>
    selectRecoveryRelease([], [], release.tag_name, "exact"),
  ).toThrow("Exact release tag not found");
  expect(
    selectRecoveryRelease([], [], release.tag_name, "package-json"),
  ).toEqual({ matchedTag: "", release: null });
});
test("rejects a temporary draft tag rather than deleting the wrong ref", () => {
  const draft = {
    id: 2,
    tag_name: "untagged-test",
    draft: true,
    body: "<!-- release-draft-sync:v2\ntag=core@1.0.0\n-->",
  };
  expect(() =>
    selectRecoveryRelease([draft], [], release.tag_name, "package-json"),
  ).toThrow("temporary tag");
});
