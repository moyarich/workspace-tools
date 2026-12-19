import { expect, test } from "vitest";
import {
  assertMutableRelease,
  releaseMutationDisposition,
} from "../../src/release-finalize/immutable-release-policy.js";

test("immutable releases are never eligible for mutation", () => {
  expect(releaseMutationDisposition(null)).toBe("eligible");
  expect(releaseMutationDisposition({})).toBe("eligible");
  expect(releaseMutationDisposition({ immutable: false })).toBe("eligible");
  expect(releaseMutationDisposition({ immutable: true })).toBe("blocked");
  expect(releaseMutationDisposition({ immutable: true }, true)).toBe(
    "audit-only",
  );
  expect(() => assertMutableRelease({ immutable: true })).toThrow("immutable");
  expect(() => assertMutableRelease({ immutable: false })).not.toThrow();
  expect(() =>
    releaseMutationDisposition({ immutable: "false" } as never),
  ).toThrow();
});
