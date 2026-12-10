import { expect, test } from "vitest";
import {
  inspectRecoveryRegistryState,
  evaluateRecoveryRegistryEligibility,
} from "../../src/release-publication/recovery-registry-state.js";

test("inspects both registries and forwards credentials only to GitHub", () => {
  const result = inspectRecoveryRegistryState(
    { name: "@test/core", version: "1.0.0" },
    "test-token",
    (_identity, registry, field) => {
      if (registry.url === "https://registry.npmjs.org") {
        expect(registry.token).toBeUndefined();
        return true;
      }
      expect(registry.token).toBe("test-token");
      return field === "versions" ? ["0.9.0"] : null;
    },
  );
  expect(result).toEqual({
    npm: "published",
    github: "missing",
    publishedRegistries: ["https://registry.npmjs.org"],
  });
});

test("registry query failures remain unknown, never missing", () => {
  expect(
    inspectRecoveryRegistryState(
      { name: "core", version: "1.0.0" },
      undefined,
      () => {
        throw new Error("network failure");
      },
    ),
  ).toEqual({ npm: "unknown", github: "unknown", publishedRegistries: [] });
});

test("concealed GitHub registry misses cannot authorize recovery", () => {
  const state = inspectRecoveryRegistryState(
    { name: "@test/core", version: "1.0.0" },
    "token",
    () => null,
  );
  expect(state.github).toBe("unknown");
  expect(evaluateRecoveryRegistryEligibility(state)).toEqual({
    verified: false,
    resetAllowed: false,
    restoreAllowed: false,
    requiresArtifactEquivalence: false,
  });
});
test("published versions block reset and require restore equivalence", () => {
  expect(
    evaluateRecoveryRegistryEligibility({
      npm: "published",
      github: "missing",
      publishedRegistries: ["https://registry.npmjs.org"],
    }),
  ).toEqual({
    verified: true,
    resetAllowed: false,
    restoreAllowed: true,
    requiresArtifactEquivalence: true,
  });
});

test("verified owner inventory establishes absence of a completely unpublished package", () => {
  const state = inspectRecoveryRegistryState(
    { name: "@test/core", version: "1.0.0" },
    "token",
    () => null,
    (name) => name === "@test/core",
  );
  expect(state.github).toBe("missing");
  expect(evaluateRecoveryRegistryEligibility(state).resetAllowed).toBe(true);
});
