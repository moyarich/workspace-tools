import { expect, test } from "vitest";
import {
  createRecoveryBeforeSnapshot,
  observeRecoveryAudit,
} from "../../src/release-finalize/recovery-audit.js";
import { renderRecoveryAfterAudit } from "../../src/release-finalize/recovery-audit-report.js";

const tag = "pkg@1";
const release = {
  id: 1,
  tag_name: tag,
  draft: true,
  name: "a | b",
  body: "notes",
  assets: [],
};
test("before-state projects metadata while after-state preserves release record", () => {
  const observed = observeRecoveryAudit("owner/repo", tag, {
    releases: () => ({ state: "known", releases: [release] }),
    ref: () => ({ state: "present", sha: "a".repeat(40) }),
  });
  expect(observed.snapshot.release).toEqual(release);
  expect(createRecoveryBeforeSnapshot(observed).release).toEqual({
    id: 1,
    name: "a | b",
    draft: true,
    immutable: null,
    prerelease: null,
    updated_at: null,
  });
  expect(
    renderRecoveryAfterAudit(observed.snapshot, "restore", true, "success"),
  ).toContain("a &#124; b");
});

test("ambiguous and unavailable state is retained for after-state but rejected for before-state", () => {
  const observed = observeRecoveryAudit("owner/repo", tag, {
    releases: () => ({
      state: "known",
      releases: [release, { ...release, id: 2 }],
    }),
    ref: () => ({ state: "unknown", reason: "request failed" }),
  });
  expect(observed.snapshot.release_state).toBe("unknown");
  expect(observed.snapshot.tag_state).toBe("unknown");
  expect(() => createRecoveryBeforeSnapshot(observed)).toThrow("Before-state");
});

test("unresolved targets never query GitHub", () => {
  const fail = () => {
    throw Error("unexpected request");
  };
  expect(
    observeRecoveryAudit("owner/repo", "", { releases: fail, ref: fail })
      .snapshot,
  ).toEqual({
    tag: null,
    tag_state: "unknown",
    release_state: "unknown",
    release: null,
  });
});
