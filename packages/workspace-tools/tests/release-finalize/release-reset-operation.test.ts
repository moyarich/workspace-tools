import { expect, test, vi } from "vitest";
import {
  executeReleaseReset,
  type ReleaseResetApi,
} from "../../src/release-finalize/release-reset-operation.js";

const tag = "pkg@1";
const published = {
  id: 1,
  tag_name: tag,
  draft: false,
  prerelease: false,
  name: "Title",
  body: "notes",
};
const draft = { ...published, id: 2, draft: true };

test("reset recreates a mutable release and verifies the resulting draft and tag", () => {
  const api: ReleaseResetApi = {
    releases: vi
      .fn()
      .mockReturnValueOnce([published])
      .mockReturnValueOnce([])
      .mockReturnValue([draft]),
    ref: vi
      .fn()
      .mockReturnValueOnce({ state: "present", sha: "a".repeat(40) })
      .mockReturnValueOnce({ state: "present", sha: "a".repeat(40) })
      .mockReturnValue({ state: "absent" }),
    deleteRelease: vi.fn(),
    deleteTag: vi.fn(),
    createDraft: vi.fn(),
  };
  expect(executeReleaseReset(api, tag, "1", false)).toBe("reset");
  expect(api.deleteRelease).toHaveBeenCalledWith("1");
  expect(api.createDraft).toHaveBeenCalledWith({
    tag_name: tag,
    name: "Title",
    body: "notes",
    prerelease: false,
  });
  expect(api.deleteTag).toHaveBeenCalledWith(tag);
});

test("preview performs no writes and immutable releases are blocked", () => {
  const api: ReleaseResetApi = {
    releases: () => [published],
    ref: () => ({ state: "absent" }),
    deleteRelease: vi.fn(),
    deleteTag: vi.fn(),
    createDraft: vi.fn(),
  };
  expect(executeReleaseReset(api, tag, "1", true)).toBe("preview");
  api.releases = () => [{ ...published, immutable: true }];
  expect(() => executeReleaseReset(api, tag, "1", false)).toThrow("immutable");
  expect(api.deleteRelease).not.toHaveBeenCalled();
  expect(api.createDraft).not.toHaveBeenCalled();
  expect(api.deleteTag).not.toHaveBeenCalled();
});
