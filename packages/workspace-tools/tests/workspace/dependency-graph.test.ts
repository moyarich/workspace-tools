import { describe, expect, it } from "vitest";
import {
  dependencyClosure,
  dependencyLevels,
} from "../../src/workspace/dependency-graph.ts";

describe("dependency-first build ordering", () => {
  it("includes reachable local dependencies only and preserves DFS order", () => {
    const graph = new Map([
      ["app", ["a", "b", "external"]],
      ["a", ["shared"]],
      ["b", ["shared"]],
      ["shared", []],
      ["unrelated", ["unrelated"]],
    ]);
    const closure = dependencyClosure(["app"], (name) => graph.get(name));
    const selected = new Map(
      [...closure].map((name) => [name, graph.get(name)!]),
    );
    expect([...dependencyLevels(selected, (name) => name).keys()]).toEqual([
      "shared",
      "a",
      "b",
      "app",
    ]);
    selected.set("shared", ["app"]);
    expect(() =>
      dependencyLevels(selected, (name) => "Cycle: " + name),
    ).toThrow("Cycle: app");
  });
});
