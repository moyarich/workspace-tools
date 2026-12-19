import { expect, test } from "vitest";
import { verifyGitHubPackageAbsence } from "../../src/release-publication/github-package-absence.js";
import type { RegistryCommand } from "../../src/release-publication/registry-transport.js";

test("requires owner identity and complete inventory", () => {
  const run: RegistryCommand = (_command, args, options) => {
    expect(options.env?.GH_TOKEN).toBe("owner-token");
    return args.includes("user")
      ? JSON.stringify({ login: "test" })
      : JSON.stringify([[{ name: "other" }]]);
  };
  expect(
    verifyGitHubPackageAbsence(".", "@test/core", "owner-token", run),
  ).toBe(true);
  expect(
    verifyGitHubPackageAbsence(".", "@other/core", "owner-token", run),
  ).toBe(false);
  expect(verifyGitHubPackageAbsence(".", "@test/core", undefined, run)).toBe(
    false,
  );
});
test("existing packages and failed inventory cannot establish absence", () => {
  const run: RegistryCommand = (_command, args) =>
    args.includes("user") ? '{"login":"test"}' : '[[{"name":"CORE"}]]';
  expect(verifyGitHubPackageAbsence(".", "@test/core", "token", run)).toBe(
    false,
  );
  expect(
    verifyGitHubPackageAbsence(".", "@test/core", "token", () => {
      throw Error("failed");
    }),
  ).toBe(false);
});
