import { expect, it } from "vitest";
import { findReleaseByTag } from "../../src/validate-release-identity/release-lookup.ts";

const tag = "v1.1.0";
const draft = {
  id: 1,
  draft: true,
  tag_name: "opaque",
  body: "<!-- release-draft-sync:v2\ntag=v1.1.0\n-->",
};
const published = { id: 2, draft: false, tag_name: tag };
it("prefers a published record over an opaque draft across pages", () => {
  expect(findReleaseByTag(JSON.stringify([[draft], [published]]), tag)).toEqual(
    published,
  );
});
it("finds an opaque draft by canonical metadata", () => {
  expect(findReleaseByTag(JSON.stringify([[draft]]), tag)).toEqual(draft);
});
it("rejects ambiguous drafts", () => {
  expect(() =>
    findReleaseByTag(JSON.stringify([draft, { ...draft, id: 3 }]), tag),
  ).toThrow(/Ambiguous/);
});
it("rejects a draft whose exact tag conflicts with its metadata", () => {
  expect(() =>
    findReleaseByTag(JSON.stringify([{ ...draft, tag_name: "v2.0.0" }]), tag),
  ).not.toThrow();
  expect(() =>
    findReleaseByTag(
      JSON.stringify([{ ...draft, tag_name: "v2.0.0" }]),
      "v2.0.0",
    ),
  ).toThrow(/Conflicting/);
});
