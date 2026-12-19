import { expect, test, vi } from "vitest";
import {
  resolveResetRecovery,
  type ResetRecoveryDependencies,
  type ResetRecoveryInput,
} from "../../src/release-finalize/reset-recovery-resolution.js";

const commit = "a".repeat(40);
const input: ResetRecoveryInput = {
  root: ".",
  repository: "owner/repo",
  selector: ".",
  matchMode: "package-json",
  exactTag: "",
  customTagPrefix: "",
  dryRun: false,
};
function dependencies(): ResetRecoveryDependencies {
  return {
    package: () => ({
      name: "pkg",
      version: "1.0.0",
      directory: ".",
      manifestPath: "package.json",
      changelogPath: "CHANGELOG.md",
      registry: "https://registry.npmjs.org",
    }),
    registry: () => ({
      npm: "missing",
      github: "missing",
      publishedRegistries: [],
    }),
    releases: vi.fn(() => []),
    ref: () => ({ state: "absent" }),
    git: () => commit,
  };
}
test("resolves unpublished versions using canonical package identity", () => {
  const outcome = resolveResetRecovery(input, dependencies());
  expect(outcome).toMatchObject({
    state: "resolved",
    result: { identity: { tag: "pkg@1.0.0" }, commit, previousTagCommit: "" },
  });
});
test("published and unknown registry states prevent release lookup", () => {
  const deps = dependencies();
  deps.registry = () => ({
    npm: "published",
    github: "missing",
    publishedRegistries: ["https://registry.npmjs.org"],
  });
  expect(resolveResetRecovery(input, deps).state).toBe("blocked");
  deps.registry = () => ({
    npm: "unknown",
    github: "missing",
    publishedRegistries: [],
  });
  expect(() => resolveResetRecovery(input, deps)).toThrow(
    "Unable to establish",
  );
  expect(deps.releases).not.toHaveBeenCalled();
});
test("unknown references and immutable releases fail closed", () => {
  const deps = dependencies();
  deps.ref = () => ({ state: "unknown", reason: "API failed" });
  expect(() => resolveResetRecovery(input, deps)).toThrow("unknown");
  deps.ref = () => ({ state: "absent" });
  deps.releases = () => [
    { id: 1, tag_name: "pkg@1.0.0", draft: false, immutable: true },
  ];
  expect(() => resolveResetRecovery(input, deps)).toThrow("immutable");
});
