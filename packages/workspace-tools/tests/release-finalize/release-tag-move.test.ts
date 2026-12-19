import { expect, test, vi } from "vitest";
import {
  executeReleaseTagMove,
  type ReleaseTagMoveApi,
} from "../../src/release-finalize/release-tag-move.js";

const tag = "pkg@1";
const commit = "a".repeat(40);
const previous = "b".repeat(40);
const input = { tag, commit, dryRun: false, requireBranchHead: true };

test("moves with a remote object lease and verifies the final reference", () => {
  const api: ReleaseTagMoveApi = {
    git: vi.fn((args: string[]) =>
      args.includes(previous + "^{commit}") ? previous : commit,
    ),
    releases: () => [],
    ref: vi
      .fn()
      .mockReturnValueOnce({ state: "present", sha: previous })
      .mockReturnValueOnce({ state: "present", sha: commit }),
  };
  expect(executeReleaseTagMove(api, input)).toEqual({
    previous,
    commit,
    dryRun: false,
  });
  expect(api.git).toHaveBeenCalledWith([
    "push",
    "--force-with-lease=refs/tags/" + tag + ":" + previous,
    "origin",
    commit + ":refs/tags/" + tag,
  ]);
});

test("previews without writes and blocks published releases", () => {
  const api: ReleaseTagMoveApi = {
    git: vi.fn(() => commit),
    releases: () => [],
    ref: () => ({ state: "absent" }),
  };
  expect(executeReleaseTagMove(api, { ...input, dryRun: true }).dryRun).toBe(
    true,
  );
  api.releases = () => [{ id: 1, tag_name: tag, draft: false }];
  expect(() => executeReleaseTagMove(api, input)).toThrow("published");
  expect(
    vi.mocked(api.git).mock.calls.some(([args]) => args[0] === "push"),
  ).toBe(false);
});
