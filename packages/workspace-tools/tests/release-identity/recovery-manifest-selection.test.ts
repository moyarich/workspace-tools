import { expect, test, vi } from "vitest";
import {
  isRecoveryManifestPath,
  selectRecoveryManifest,
} from "../../src/release-identity/recovery-manifest-selection.js";

const read = (manifestPath: string) => ({
  manifestPath,
  manifest: { name: "@scope/core", version: "1.0.0" },
});

test("prefers directory selection and deduplicates identical candidates", () => {
  const reader = vi.fn(read);
  expect(
    selectRecoveryManifest(
      "libs/core",
      ["libs/core/package.json", "other/package.json"],
      reader,
    ).manifestPath,
  ).toBe("libs/core/package.json");
  expect(reader).toHaveBeenCalledTimes(1);
  expect(
    selectRecoveryManifest(
      "@scope/core",
      ["libs/core/package.json", "libs/core/package.json"],
      read,
    ).manifestPath,
  ).toBe("libs/core/package.json");
});

test("rejects ambiguous names and excludes unsafe tree paths", () => {
  expect(() =>
    selectRecoveryManifest(
      "@scope/core",
      ["a/package.json", "b/package.json"],
      read,
    ),
  ).toThrow("Expected one package");
  for (const path of [
    "../package.json",
    "/package.json",
    "node_modules/core/package.json",
    "a/../package.json",
  ])
    expect(isRecoveryManifestPath(path)).toBe(false);
  expect(isRecoveryManifestPath("package.json")).toBe(true);
});
