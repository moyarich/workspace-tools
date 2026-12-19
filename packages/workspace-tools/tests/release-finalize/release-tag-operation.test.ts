import { expect, test, vi } from "vitest";
import { executeReleaseTagOperation } from "../../src/release-finalize/release-tag-operation.js";
import type { ReleaseTagMoveApi } from "../../src/release-finalize/release-tag-move.js";
const sha = "a".repeat(40);
test("creates a tag using an empty remote lease and confirms the remote identity", () => {
  const git = vi.fn((args: string[]) => (args[0] === "rev-parse" ? sha : ""));
  const ref = vi
    .fn<ReleaseTagMoveApi["ref"]>()
    .mockReturnValueOnce({ state: "absent" })
    .mockReturnValueOnce({ state: "present", sha });
  executeReleaseTagOperation(
    { git, ref, releases: () => [] },
    "create",
    "v1.2.3",
  );
  expect(git).toHaveBeenCalledWith([
    "push",
    "--force-with-lease=refs/tags/v1.2.3:",
    "origin",
    sha + ":refs/tags/v1.2.3",
  ]);
});
test("blocks a major tag mutation owned by an immutable release", () => {
  const git = vi.fn((args: string[]) => (args[0] === "rev-parse" ? sha : ""));
  expect(() =>
    executeReleaseTagOperation(
      {
        git,
        ref: () => ({ state: "present", sha }),
        releases: () => [
          { id: 1, tag_name: "v1", draft: false, immutable: true },
        ],
      },
      "move-major",
      "v1",
    ),
  ).toThrow("Release is immutable");
  expect(git.mock.calls.some(([args]) => args[0] === "push")).toBe(false);
});
