import { describe, expect, it } from "vitest";
import {
  ensureReleaseRecord,
  type GitHubRelease,
  type ReleaseRecordApi,
} from "../../src/release-publication/release-record.ts";
const sha = "a".repeat(40);
const options = {
  tag: "v1.2.3",
  name: "Release",
  notes: "New",
  targetRef: sha,
  targetCommit: sha,
  draft: false,
  expectedBranch: "",
  expectedDraftId: "",
  expectedDraftBody: "",
};
const draft = {
  id: 123,
  tag_name: "v1.2.3",
  draft: true,
  body: "Reviewed",
  html_url: "https://github.com/owner/repo/releases/123",
};
function fixture(initial: GitHubRelease | null, live = sha) {
  let current = initial;
  const writes: unknown[] = [];
  const api: ReleaseRecordApi = {
    list: () => (current ? [[current]] : [[]]),
    get: () => current!,
    branchCommit: () => live,
    create: (fields) => {
      writes.push(fields);
      current = { ...draft, ...fields };
      return current;
    },
    update: (id, fields) => {
      writes.push({ id, ...fields });
      current = { ...current!, ...fields };
      return current;
    },
  };
  return { api, writes };
}
describe("release record reconciliation", () => {
  it("creates records and never modifies published releases", () => {
    const fresh = fixture(null);
    expect(ensureReleaseRecord(fresh.api, options)).toMatchObject({
      action: "created",
      status: "published",
    });
    const published = fixture({ ...draft, draft: false });
    expect(ensureReleaseRecord(published.api, options).action).toBe("skipped");
    expect(published.writes).toEqual([]);
  });
  it("publishes selected drafts without replacing notes", () => {
    const { api, writes } = fixture(draft);
    expect(
      ensureReleaseRecord(api, {
        ...options,
        expectedDraftId: "123",
        expectedDraftBody: "Reviewed",
        expectedBranch: "main",
      }).status,
    ).toBe("published");
    expect(writes).toEqual([{ id: 123, tag_name: "v1.2.3", draft: false }]);
  });
  it("rejects changed drafts and stale branches before writing", () => {
    const changed = fixture(draft);
    expect(() =>
      ensureReleaseRecord(changed.api, {
        ...options,
        expectedDraftId: "123",
        expectedDraftBody: "Other",
      }),
    ).toThrow();
    expect(changed.writes).toEqual([]);
    const stale = fixture(draft, "b".repeat(40));
    expect(() =>
      ensureReleaseRecord(stale.api, { ...options, expectedBranch: "main" }),
    ).toThrow();
    expect(stale.writes).toEqual([]);
  });
  it("preserves legacy draft notes and updates drafts", () => {
    const legacy = fixture(draft);
    ensureReleaseRecord(legacy.api, options);
    expect(legacy.writes).toEqual([
      {
        id: 123,
        tag_name: "v1.2.3",
        name: "Release",
        body: "Reviewed",
        draft: false,
      },
    ]);
    const preview = fixture(draft);
    expect(
      ensureReleaseRecord(preview.api, { ...options, draft: true }).action,
    ).toBe("updated");
  });
});

it("rejects a selected draft whose canonical tag changed after listing", () => {
  const { api, writes } = fixture(draft);
  api.get = () => ({ ...draft, tag_name: "v9.9.9" });
  expect(() =>
    ensureReleaseRecord(api, {
      ...options,
      expectedDraftId: "123",
      expectedDraftBody: "Reviewed",
    }),
  ).toThrow();
  expect(writes).toEqual([]);
});
