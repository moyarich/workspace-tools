import { describe, expect, it } from "vitest";
import {
  selectRegistryEntries,
  requireRegistryUrl,
} from "../../src/release-publication/registry-selection.ts";
describe("shared registry selection", () => {
  const defaults = {
    first: { enabled: true, required: true },
    second: { enabled: true, required: false },
    off: { enabled: false, required: true },
  };
  it.each(["npm", "vscode", "browser"] as const)(
    "keeps required destinations independent of %s selection",
    (kind) => {
      const result = selectRegistryEntries(kind, defaults, {}, "second");
      expect(result.selected.map(([alias]) => alias)).toEqual(["second"]);
      expect(result.required.map(([alias]) => alias)).toEqual(["first"]);
      expect(() => selectRegistryEntries(kind, defaults, {}, "off")).toThrow(
        "disabled",
      );
      expect(() =>
        selectRegistryEntries(
          kind,
          defaults,
          { first: { enabled: "false" } },
          "all",
        ),
      ).toThrow();
    },
  );
  it("preserves artifact-specific alias and override constraints", () => {
    expect(
      selectRegistryEntries("npm", { Upper: {} }, {}, "all").selected,
    ).toHaveLength(1);
    expect(() =>
      selectRegistryEntries("vscode", { Upper: {} }, {}, "all"),
    ).toThrow();
    expect(() =>
      selectRegistryEntries(
        "browser",
        defaults,
        { first: { url: "https://example.com" } },
        "all",
      ),
    ).toThrow();
  });
  it("rejects unsafe registry endpoints", () => {
    expect(requireRegistryUrl("https://example.com", "first")).toBe(
      "https://example.com",
    );
    for (const value of [
      "http://example.com",
      "https://user:pass@example.com",
      "https://example.com?a=b",
      "https://example.com#x",
      null,
    ])
      expect(() => requireRegistryUrl(value, "first")).toThrow();
  });
});
