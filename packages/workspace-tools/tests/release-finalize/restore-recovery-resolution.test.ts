import { expect, test, vi } from "vitest";
import {
  resolveRestoreRecovery,
  type RestoreRecoveryDependencies,
  type RestoreRecoveryInput,
} from "../../src/release-finalize/restore-recovery-resolution.js";

const commit = "a".repeat(40);
const input: RestoreRecoveryInput = {
  root: ".",
  repository: "owner/repo",
  selector: ".",
  source: "commit:" + commit,
  matchMode: "package-json",
  exactTag: "",
  customTagPrefix: "",
  dryRun: false,
  skipFinalized: false,
};
function dependencies(): RestoreRecoveryDependencies {
  return {
    source: () => ({
      source: input.source,
      kind: "commit",
      resolvedKind: "commit",
      value: commit,
      commit,
    }),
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
    equivalence: vi.fn(),
    tags: () => [],
    releases: () => [],
  };
}

test("unpublished versions resolve without artifact equivalence", () => {
  const deps = dependencies();
  const outcome = resolveRestoreRecovery(input, deps);
  expect(outcome.state).toBe("resolved");
  expect(deps.equivalence).not.toHaveBeenCalled();
});

test("unknown registry and mismatched published artifacts block resolution", () => {
  const deps = dependencies();
  deps.registry = () => ({
    npm: "unknown",
    github: "missing",
    publishedRegistries: [],
  });
  expect(() => resolveRestoreRecovery(input, deps)).toThrow("Unable to verify");
  deps.registry = () => ({
    npm: "published",
    github: "missing",
    publishedRegistries: ["https://registry.npmjs.org"],
  });
  deps.equivalence = () => ({
    equivalent: false,
    matchedRegistry: null,
    attempts: [],
  });
  expect(resolveRestoreRecovery(input, deps).state).toBe("mismatch");
});
