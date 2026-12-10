import { expect, test, vi } from "vitest";
import {
  executeReleaseDelete,
  verifyReleaseDelete,
} from "../../src/release-finalize/release-delete-operation.js";
import type { ReleaseDeleteOperationApi } from "../../src/release-finalize/release-delete-operation.js";

const tag = "pkg@1";
const sha = "a".repeat(40);
const release = { id: 1, tag_name: tag, draft: false };

test("revalidates the ref and release ownership before deleting the tag", () => {
  const calls: string[] = [];
  const api: ReleaseDeleteOperationApi = {
    releases: vi.fn().mockReturnValueOnce([release]).mockReturnValueOnce([]),
    ref: () => ({ state: "present", sha }),
    deleteRelease: (id) => calls.push(id),
    deleteTag: (name) => calls.push(name),
  };
  executeReleaseDelete(api, { tag, releaseId: "1", tagSha: sha });
  expect(calls).toEqual(["1", tag]);
  expect(api.releases).toHaveBeenCalledTimes(2);
});

test("rejects immutable records and changed refs before writes", () => {
  const api: ReleaseDeleteOperationApi = {
    releases: () => [{ ...release, immutable: true }],
    ref: () => ({ state: "present", sha }),
    deleteRelease: vi.fn(),
    deleteTag: vi.fn(),
  };
  expect(() =>
    executeReleaseDelete(api, { tag, releaseId: "1", tagSha: sha }),
  ).toThrow("immutable");
  api.releases = () => [release];
  expect(() =>
    executeReleaseDelete(api, { tag, releaseId: "1", tagSha: "b".repeat(40) }),
  ).toThrow("changed");
  expect(api.deleteRelease).not.toHaveBeenCalled();
  expect(api.deleteTag).not.toHaveBeenCalled();
});

test("verification requires known absence of both release and tag", () => {
  const api: ReleaseDeleteOperationApi = {
    releases: () => [],
    ref: () => ({ state: "absent" }),
    deleteRelease: vi.fn(),
    deleteTag: vi.fn(),
  };
  expect(() => verifyReleaseDelete(api, tag)).not.toThrow();
  api.ref = () => ({ state: "unknown", reason: "failure" });
  expect(() => verifyReleaseDelete(api, tag)).toThrow("unknown");
  api.ref = () => ({ state: "absent" });
  api.releases = () => [release];
  expect(() => verifyReleaseDelete(api, tag)).toThrow("changed");
});
