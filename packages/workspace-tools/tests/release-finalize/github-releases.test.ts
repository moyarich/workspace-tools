import { expect, test } from "vitest";
import {
  listGitHubReleases,
  parseGitHubReleasePages,
  queryGitHubReleases,
} from "../../src/release-finalize/github-releases.js";

const release = { id: 1, tag_name: "pkg@1.0.0", draft: true, assets: [] };
test("validates and flattens paginated records while retaining metadata", () => {
  expect(
    listGitHubReleases("owner/repo", (args) => {
      expect(args).toEqual([
        "api",
        "--paginate",
        "--slurp",
        "repos/owner/repo/releases?per_page=100",
      ]);
      return JSON.stringify([[release], [{ ...release, id: 2 }]]);
    }),
  ).toEqual([release, { ...release, id: 2 }]);
  expect(parseGitHubReleasePages("[[]]")).toEqual([]);
});

test("rejects malformed and duplicate records", () => {
  for (const input of [
    [],
    {},
    [release],
    [[release], [release]],
    [[{ ...release, draft: "false" }]],
    [[{ ...release, immutable: "false" }]],
  ]) {
    expect(() => parseGitHubReleasePages(JSON.stringify(input))).toThrow();
  }
});

test("unknown inventory cannot be interpreted as absence", () => {
  const fail = () => {
    throw Error("request failed");
  };
  expect(queryGitHubReleases("owner/repo", fail).state).toBe("unknown");
  expect(() => listGitHubReleases("owner/repo", fail)).toThrow("inventory");
  expect(queryGitHubReleases("owner/repo", () => "broken JSON").state).toBe(
    "unknown",
  );
});
