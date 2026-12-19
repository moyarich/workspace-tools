import { describe, it, expect } from "vitest";
import { validateBrowserManifest } from "../../src/browser-extension-publish/manifest";
describe("browser extension manifest validation", () => {
  it("rejects a path outside the workspace", () => {
    expect(() => validateBrowserManifest("../../outside", "chrome")).toThrow(
      /inside the workspace/,
    );
  });
});
