import { expect, test } from "vitest";
import {
  selectReleaseDeleteTags,
  resolveReleaseDeleteTarget,
  releaseDeleteTargetOutputs,
} from "../../src/release-finalize/release-delete-target.js";

test("exact match wins and fuzzy matching is explicit and deduplicated", () => {
  const tags = ["pkg@1", "pkg@10", "pkg@1"];
  expect(selectReleaseDeleteTags(tags, "pkg@1", false)).toEqual(["pkg@1"]);
  expect(selectReleaseDeleteTags(tags, "PKG", false)).toEqual([
    "pkg@1",
    "pkg@10",
  ]);
  expect(selectReleaseDeleteTags(tags, "PKG", true)).toEqual([]);
});

test("ambiguous searches never query an individual ref", () => {
  const result = resolveReleaseDeleteTarget("owner/repo", "pkg", false, {
    tags: () => ["pkg@1", "pkg@2"],
    releases: () => [],
    ref: () => {
      throw Error("unexpected lookup");
    },
  });
  expect(result).toEqual({ state: "ambiguous", matches: ["pkg@1", "pkg@2"] });
});

test("resolves release-only targets and rejects unknown ref states", () => {
  const release = { id: 1, tag_name: "pkg@1", draft: true, assets: [] };
  const dependencies = { tags: () => [], releases: () => [release] };
  const target = resolveReleaseDeleteTarget("owner/repo", "pkg@1", true, {
    ...dependencies,
    ref: () => ({ state: "absent" }),
  });
  if (target.state !== "resolved") throw Error("expected target");
  expect(releaseDeleteTargetOutputs(target)["release-id"]).toBe("1");
  expect(releaseDeleteTargetOutputs(target)["tag-exists"]).toBe("false");
  expect(() =>
    resolveReleaseDeleteTarget("owner/repo", "pkg@1", true, {
      ...dependencies,
      ref: () => ({ state: "unknown", reason: "failure" }),
    }),
  ).toThrow("unknown");
});
