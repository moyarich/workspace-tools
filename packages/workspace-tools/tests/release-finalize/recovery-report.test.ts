import { expect, test } from "vitest";
import {
  renderRecoveryRegistryReport,
  renderResetBlockedReport,
  renderRestoreMismatchReport,
  renderRestoreRecoveryReport,
} from "../../src/release-finalize/recovery-report.js";

test("renders registry policy and blocked previews", () => {
  const registry = { npm: "published", github: "absent" };
  expect(renderRecoveryRegistryReport(registry, true)).toContain(
    "| npmjs.org | **published** | block |",
  );
  expect(renderRecoveryRegistryReport(registry, false)).not.toContain(
    "Reset action",
  );
  expect(renderResetBlockedReport()).toContain("Reset is prohibited");
  expect(renderRestoreMismatchReport([{ error: "mismatch" }])).toContain(
    '"error": "mismatch"',
  );
});

test("renders restore identity, audit status and equivalence", () => {
  const report = renderRestoreRecoveryReport({
    package: {
      name: "pkg",
      version: "1.0.0",
      registry: "https://registry.npmjs.org",
    },
    identity: { tag: "pkg@1.0.0" },
    source: {
      kind: "commit",
      resolvedKind: "commit",
      value: "a|b\n<test>",
      commit: "a".repeat(40),
    },
    backup: {
      releaseId: "1",
      bodyBase64: "",
      updatedAt: "",
      seedSha: "",
      disposition: "audit-only",
    },
    registry: { npm: "published", github: "absent" },
    matchedTag: "",
    status: "matched",
    matchedRegistry: "npm",
    attempts: [{ equivalent: true }],
  });
  expect(report).toContain("a&#124;b &#60;test&#62;");
  expect(report).toContain("| Finalized release (audit only) | true |");
  expect(report).toContain("Matched published copy: npm");
  expect(report).toContain('"equivalent": true');
});
