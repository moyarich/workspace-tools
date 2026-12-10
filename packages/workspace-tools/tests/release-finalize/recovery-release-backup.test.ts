import { expect, test } from "vitest";
import { prepareRecoveryReleaseBackup } from "../../src/release-finalize/recovery-release-backup.js";
const tag = "core@1.0.0";
const seed = "a".repeat(40);
const body =
  "<!-- release-draft-sync:v2\npackage=core\nversion=1.0.0\ntag=" +
  tag +
  "\ntarget=core\nseed-sha=" +
  seed +
  "\n-->\n\nNotes\n";
test("preserves exact body bytes and reads canonical seed", () => {
  const backup = prepareRecoveryReleaseBackup(
    { id: 1, body, created_at: "2026-01-01" },
    tag,
    "restore",
    false,
    false,
  );
  expect(backup.seedSha).toBe(seed);
  expect(Buffer.from(backup.bodyBase64, "base64").toString()).toBe(body);
  expect(backup.updatedAt).toBe("2026-01-01");
});
test("immutable releases never authorize mutation", () => {
  const release = { id: 1, immutable: true };
  expect(
    prepareRecoveryReleaseBackup(release, tag, "reset", true, true).disposition,
  ).toBe("blocked");
  expect(
    prepareRecoveryReleaseBackup(release, tag, "restore", false, false)
      .disposition,
  ).toBe("blocked");
  expect(
    prepareRecoveryReleaseBackup(release, tag, "restore", true, false)
      .disposition,
  ).toBe("audit-only");
  expect(
    prepareRecoveryReleaseBackup(release, tag, "restore", false, true)
      .disposition,
  ).toBe("audit-only");
});
test("missing release and malformed seed metadata", () => {
  expect(
    prepareRecoveryReleaseBackup(null, tag, "restore", false, false).releaseId,
  ).toBe("");
  expect(() =>
    prepareRecoveryReleaseBackup(
      { id: 1, body: "<!-- release-draft-sync:seed-sha=bad -->" },
      tag,
      "restore",
      false,
      false,
    ),
  ).toThrow("Invalid release seed SHA");
});
