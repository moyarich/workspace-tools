import { expect, test } from "vitest";
import {
  isRegularGitBlob,
  parseGitTree,
  parseRemoteGitTree,
} from "../../src/git/tree.js";

const sha = "a".repeat(40);
test("preserves paths including tabs and trailing spaces in NUL-delimited trees", () => {
  const entries = parseGitTree(
    "100644 blob " +
      sha +
      "\tpath\twith space \0" +
      "120000 blob " +
      sha +
      "\tlink\0",
  );
  expect(entries[0]?.path).toBe("path\twith space ");
  expect(entries.filter(isRegularGitBlob)).toHaveLength(1);
  expect(() => parseGitTree("100644 blob " + sha + "\tfile")).toThrow(
    "Incomplete",
  );
  expect(() => parseGitTree("invalid\0")).toThrow("Invalid");
});

test("rejects incomplete, malformed and duplicate remote trees", () => {
  const entry = { mode: "100644", type: "blob", sha, path: "package.json" };
  expect(
    parseRemoteGitTree(JSON.stringify({ truncated: false, tree: [entry] })),
  ).toEqual([entry]);
  for (const tree of [
    { truncated: true, tree: [] },
    { truncated: false, tree: [null] },
    { truncated: false, tree: [entry, entry] },
  ])
    expect(() => parseRemoteGitTree(JSON.stringify(tree))).toThrow();
});
