import { describe, expect, it } from "vitest";
import { resolveRecoveryIdentity } from "../../src/release-identity/recovery-identity.ts";

describe("recovery identity", () => {
  const input = {
    packageName: "@scope/widget",
    packageDirectory: "packages/widget",
    version: "1.2.3",
    matchMode: "package-json",
  };

  it("uses the manifest name for workspace and root packages", () => {
    for (const packageDirectory of [".", input.packageDirectory]) {
      expect(resolveRecoveryIdentity({ ...input, packageDirectory })).toEqual({
        tag: "@scope/widget@1.2.3",
        tagPrefix: "@scope/widget@",
        releaseName: "@scope/widget v1.2.3",
      });
    }
  });

  it("preserves explicit tag prefixes", () => {
    expect(
      resolveRecoveryIdentity({ ...input, customTagPrefix: "v" }).tag,
    ).toBe("v1.2.3");
  });

  it("accepts exact canonical and legacy workspace tags", () => {
    for (const exactTag of ["@scope/widget@1.2.3", "packages/widget@1.2.3"]) {
      expect(
        resolveRecoveryIdentity({ ...input, matchMode: "exact", exactTag }).tag,
      ).toBe(exactTag);
    }
  });

  it("rejects missing, unrelated and wrong-version exact tags", () => {
    for (const exactTag of ["", "other@1.2.3", "@scope/widget@2.0.0"]) {
      expect(() =>
        resolveRecoveryIdentity({ ...input, matchMode: "exact", exactTag }),
      ).toThrow();
    }
  });

  it("rejects unsupported match modes", () => {
    expect(() =>
      resolveRecoveryIdentity({ ...input, matchMode: "fuzzy" }),
    ).toThrow();
  });
});
