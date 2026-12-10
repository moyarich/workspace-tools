import { describe, expect, it } from "vitest";
import { resolveExtensionRegistries } from "../../src/release-publication/extension-registry-policy.ts";
describe("extension registry policy", () => {
  const browser = {
    chrome: { enabled: true, required: true },
    firefox: { enabled: true, required: false },
  };
  it("preserves required targets independently from selection", () => {
    expect(
      resolveExtensionRegistries("browser", browser, {}, "firefox"),
    ).toMatchObject({ selected: ["firefox"], required: ["chrome"] });
  });
  it("rejects unknown aliases, credentials overrides and disabled selection", () => {
    expect(() =>
      resolveExtensionRegistries(
        "browser",
        browser,
        { other: { enabled: true } },
        "all",
      ),
    ).toThrow();
    expect(() =>
      resolveExtensionRegistries(
        "browser",
        browser,
        { chrome: { url: "https://example.com" } },
        "all",
      ),
    ).toThrow();
    expect(() =>
      resolveExtensionRegistries(
        "browser",
        browser,
        { chrome: { enabled: false } },
        "chrome",
      ),
    ).toThrow();
  });
  it("validates VS Code registry definitions and keeps publication fields", () => {
    const entry = {
      url: "https://example.com",
      backend: "ovsx",
      "publish-command": "publish",
      "token-source": "PAT",
      "token-env": "PAT",
    };
    expect(
      resolveExtensionRegistries("vscode", { custom: entry }, {}, "all")
        .targets,
    ).toEqual([{ ...entry, alias: "custom" }]);
    expect(() =>
      resolveExtensionRegistries(
        "vscode",
        { custom: entry },
        { custom: { url: "http://example.com" } },
        "all",
      ),
    ).toThrow();
  });
});
