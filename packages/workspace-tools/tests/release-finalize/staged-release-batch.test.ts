import { expect, test, vi } from "vitest";
import { runStagedReleaseBatch } from "../../src/release-finalize/staged-release-batch.js";
import type { createStagedReleaseApi } from "../../src/release-finalize/staged-release-api.js";

function dependencies() {
  const api: ReturnType<typeof createStagedReleaseApi> = {
    listReleases: vi.fn(() => []),
    release: vi.fn(() => {
      throw Error("Unexpected release lookup");
    }),
    commit: vi.fn(() => {
      throw Error("Unexpected commit lookup");
    }),
    tagExists: vi.fn(() => false),
    archive: vi.fn(() => {
      throw Error("Unexpected archive");
    }),
    updateBody: vi.fn(() => {
      throw Error("Unexpected update");
    }),
    publish: vi.fn(),
  };
  return {
    api,
    query: vi.fn(async () => false),
    reporter: { log: vi.fn(), error: vi.fn(), summary: vi.fn() },
  };
}

test("empty inventories complete without publication or registry access", async () => {
  const { api, query, reporter } = dependencies();
  expect(
    await runStagedReleaseBatch(
      { repository: "owner/repo", dryRun: true },
      api,
      query,
      reporter,
    ),
  ).toEqual({ failed: false });
  expect(api.publish).not.toHaveBeenCalled();
  expect(query).not.toHaveBeenCalled();
});

test("missing explicit release IDs return failure without setting process state", async () => {
  const { api, query, reporter } = dependencies();
  expect(
    await runStagedReleaseBatch(
      { repository: "owner/repo", dryRun: true, releaseId: "123" },
      api,
      query,
      reporter,
    ),
  ).toEqual({ failed: true });
  expect(reporter.summary).toHaveBeenCalledWith(
    "Requested release ID not found.\n",
  );
  expect(api.publish).not.toHaveBeenCalled();
});
