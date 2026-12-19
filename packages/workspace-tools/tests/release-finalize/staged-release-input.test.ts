import { parseGitHubResourceId } from "../../src/github-api/resource-id.js";
import { expect, test, vi } from "vitest";
import { readStagedReleaseInput } from "../../src/release-finalize/staged-release-input.js";
import { markStagedReleasePending } from "../../src/release-finalize/staged-release-pending.js";

const env = { GITHUB_REPOSITORY: "owner/repo" };
test("defaults to preview and validates explicit live inputs", () => {
  expect(readStagedReleaseInput("finalize", env)).toEqual({
    operation: "finalize",
    repository: "owner/repo",
    dryRun: true,
  });
  expect(
    readStagedReleaseInput("finalize", {
      ...env,
      DRY_RUN: "false",
      RELEASE_ID: "123",
    }),
  ).toMatchObject({ dryRun: false, releaseId: "123" });
  expect(() =>
    readStagedReleaseInput("finalize", { ...env, DRY_RUN: "yes" }),
  ).toThrow();
  for (const id of ["0", "-1", "1e3", " 1", "9007199254740992"])
    expect(() => parseGitHubResourceId(id)).toThrow(
      "Invalid GitHub resource ID",
    );
});

test("rejects malformed pending publication inputs before API construction", () => {
  expect(() =>
    readStagedReleaseInput("mark", {
      ...env,
      RELEASE_ID: "1",
      RELEASE_COMMIT: "bad",
    }),
  ).toThrow("Invalid staged release commit");
  expect(() =>
    readStagedReleaseInput("mark", {
      ...env,
      RELEASE_ID: "1",
      RELEASE_COMMIT: "a".repeat(40),
      ARTIFACT_TYPE: "other",
    }),
  ).toThrow("Invalid staged artifact type");
});

test("refuses pending metadata when the selected release identity changed", async () => {
  const publication = {
    schemaVersion: 1,
    tag: "pkg@1.0.0",
    commit: "a".repeat(40),
    package: "pkg",
    version: "1.0.0",
    targets: [],
  };
  const api = {
    release: vi.fn(async () => ({
      id: 2,
      draft: true,
      tag_name: publication.tag,
      assets: [],
      html_url: "",
    })),
    commit: vi.fn(),
    tagExists: vi.fn(),
    archive: vi.fn(),
    updateBody: vi.fn(),
  };
  await expect(
    markStagedReleasePending({ releaseId: 1, publication }, api),
  ).rejects.toThrow("Release identity changed");
  expect(api.updateBody).not.toHaveBeenCalled();
});
