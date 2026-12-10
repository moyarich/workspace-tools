import { expect, test } from "vitest";
import { verifyRecoveryMutation } from "../../src/release-finalize/recovery-mutation-guard.js";

const release = { id: 1, tag_name: "pkg@1.0.0", draft: true };
const tag = release.tag_name;

test("rejects stale recovery identities including newly created releases", () => {
  expect(verifyRecoveryMutation([[release]], tag, { expectedId: "1" })).toEqual(
    release,
  );
  expect(verifyRecoveryMutation([], tag, { expectedId: "" })).toBeNull();
  expect(() =>
    verifyRecoveryMutation([release], tag, { expectedId: "" }),
  ).toThrow("changed");
  expect(() => verifyRecoveryMutation([], tag, { expectedId: "1" })).toThrow(
    "changed",
  );
  expect(() =>
    verifyRecoveryMutation([release, { ...release, id: 2 }], tag),
  ).toThrow();
});

test("blocks immutable releases and published owners of tags", () => {
  expect(() =>
    verifyRecoveryMutation([{ ...release, immutable: true }], tag),
  ).toThrow("immutable");
  expect(() =>
    verifyRecoveryMutation([{ ...release, draft: false }], tag, {
      requireDraft: true,
    }),
  ).toThrow("published");
  expect(
    verifyRecoveryMutation([release], tag, { requireDraft: true }),
  ).toEqual(release);
});
