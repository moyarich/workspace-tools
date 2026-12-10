import { expect, test } from "vitest";
import { resolveRegistryPolicy } from "../../src/release-publication/registry-policy.ts";

const defaults = {
  registries: {
    npm: { url: "https://registry.npmjs.org", backend: "npm" },
    github: { url: "https://npm.pkg.github.com", backend: "github" },
  },
};

test("registry selection preserves required destinations for the asynchronous finalizer", () => {
  const { targets, requiredTargets } = resolveRegistryPolicy(
    defaults,
    {},
    "npm",
  );
  expect(targets.map(({ alias }) => alias)).toEqual(["npm"]);
  expect(requiredTargets.map(({ alias }) => alias)).toEqual(["npm", "github"]);
  expect(resolveRegistryPolicy(defaults, {}, "all").requiredTargets).toEqual(
    requiredTargets,
  );
});

test("caller policy controls optionality, enabled destinations, and valid URLs", () => {
  const overrides = {
    registries: {
      github: { required: false },
      disabled: { enabled: false },
    },
  };
  const { targets, requiredTargets } = resolveRegistryPolicy(
    defaults,
    overrides,
    "all",
  );
  expect(targets.map(({ alias }) => alias)).toEqual(["npm", "github"]);
  expect(requiredTargets.map(({ alias }) => alias)).toEqual(["npm"]);
  expect(() => resolveRegistryPolicy(defaults, overrides, "disabled")).toThrow(
    "disabled",
  );
  expect(() =>
    resolveRegistryPolicy(defaults, {}, "npm", "https://another.example"),
  ).toThrow("multi-destination");
});
