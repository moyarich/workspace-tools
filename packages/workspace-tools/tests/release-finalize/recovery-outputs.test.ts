import { serializeActionOutputs } from "../../src/github-actions/outputs.js";
import { expect, test } from "vitest";
import {
  resetRecoveryOutputs,
  restoreRecoveryOutputs,
  type RecoveryResolution,
} from "../../src/release-finalize/recovery-outputs.js";

const result: RecoveryResolution = {
  package: {
    name: "pkg",
    version: "1.0.0",
    directory: ".",
    manifestPath: "package.json",
    changelogPath: "CHANGELOG.md",
    registry: "https://registry.npmjs.org",
  },
  identity: { tag: "pkg@1.0.0", tagPrefix: "pkg@", releaseName: "pkg 1.0.0" },
  backup: {
    releaseId: "1",
    bodyBase64: "YWJj",
    updatedAt: "",
    seedSha: "",
    disposition: "eligible",
  },
};

test("reset preserves output names and matching mode", () => {
  const input = { ...result, commit: "a".repeat(40), previousTagCommit: "" };
  const outputs = resetRecoveryOutputs({ ...input, matchMode: "package-json" });
  expect(outputs["release-query"]).toBe("1.0.0");
  expect(outputs["backup-body-base64"]).toBe("YWJj");
  expect(
    resetRecoveryOutputs({ ...input, matchMode: "exact" })["release-query"],
  ).toBe("pkg@1.0.0");
  expect(() =>
    resetRecoveryOutputs({
      ...input,
      matchMode: "exact",
      backup: { ...result.backup, disposition: "audit-only" },
    }),
  ).toThrow();
});

test("restore reports audit-only state and serializes attempts", () => {
  const outputs = restoreRecoveryOutputs({
    ...result,
    backup: { ...result.backup, disposition: "audit-only" },
    source: {
      source: "commit:abc",
      kind: "commit",
      resolvedKind: "commit",
      value: "abc",
      commit: "a".repeat(40),
    },
    registry: { npm: "published", github: "absent" },
    matchedTag: result.identity.tag,
    status: "matched",
    matchedRegistry: "npm",
    attempts: [{ equivalent: true }],
  });
  expect(outputs["audit-finalized"]).toBe("true");
  expect(outputs["equivalence-results"]).toBe('[{"equivalent":true}]');
  expect(serializeActionOutputs(outputs)).toContain(
    "restore-source=commit:abc\n",
  );
});

test("rejects output record injection", () => {
  expect(() =>
    serializeActionOutputs({ name: "pkg\naudit-finalized=false" }),
  ).toThrow();
  expect(() => serializeActionOutputs({ "bad=key": "value" })).toThrow();
});
