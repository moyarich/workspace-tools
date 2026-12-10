import { expect, test } from "vitest";
import {
  listGitHubTags,
  parseGitHubTagPages,
} from "../../src/release-finalize/github-tags.js";

test("reads complete paginated tag inventories", () => {
  expect(
    listGitHubTags("owner/repo", (args) => {
      expect(args).toEqual([
        "api",
        "--paginate",
        "--slurp",
        "repos/owner/repo/tags?per_page=100",
      ]);
      return '[[{"name":"v1"}],[{"name":"v2"}]]';
    }),
  ).toEqual(["v1", "v2"]);
  expect(parseGitHubTagPages("[[]]")).toEqual([]);
});

test("rejects invalid or duplicated tag records and transport failures", () => {
  for (const response of [
    "[]",
    "{}",
    "[[{}]]",
    '[[{"name":"v1"}],[{"name":"v1"}]]',
  ]) {
    expect(() => parseGitHubTagPages(response)).toThrow();
  }
  expect(() =>
    listGitHubTags("owner/repo", () => {
      throw Error("request failed");
    }),
  ).toThrow("request failed");
});
