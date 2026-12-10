import { expect, test, vi } from "vitest";
import { createReleaseRecordApi } from "../../src/release-publication/release-record-api.js";

const record = {
  id: 1,
  tag_name: "v1.0.0",
  draft: true,
  html_url: "https://github.com/owner/repo/releases/1",
};

test("validates release identity and sends metadata as JSON", () => {
  const request = vi.fn(() => JSON.stringify(record));
  const api = createReleaseRecordApi("owner/repo", request);
  expect(api.update(1, { body: "notes" })).toEqual(record);
  expect(request).toHaveBeenCalledWith(
    ["api", "--method", "PATCH", "repos/owner/repo/releases/1", "--input", "-"],
    { input: '{"body":"notes"}' },
  );
  expect(() => api.get(2)).toThrow("Invalid release record response");
  expect(() => api.get(0)).toThrow("Invalid GitHub resource ID");
});

test("requires an exact branch commit reference", () => {
  const sha = "a".repeat(40);
  const api = createReleaseRecordApi("owner/repo", () =>
    JSON.stringify({ ref: "refs/heads/main", object: { type: "commit", sha } }),
  );
  expect(api.branchCommit("main")).toBe(sha);
  expect(() => api.branchCommit("other")).toThrow(
    "Invalid release branch response",
  );
});
