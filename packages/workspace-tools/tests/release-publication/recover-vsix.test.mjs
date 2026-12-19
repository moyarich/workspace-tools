import { test, expect } from "vitest";
import { vsixUrl } from "../../src/release-publication/recover-vsix.ts";
test("marketplace recovery pins publisher, extension, version and platform", () => {
  const url = vsixUrl("marketplace", "moya.extension", "1.2.3", "linux-x64");
  expect(url.origin).toBe("https://marketplace.visualstudio.com");
  expect(url.pathname).toBe(
    "/_apis/public/gallery/publishers/moya/vsextensions/extension/1.2.3/vspackage",
  );
  expect(url.searchParams.get("targetPlatform")).toBe("linux-x64");
});
test("Open VSX recovery selects exact version", () => {
  expect(vsixUrl("openvsx", "moya.extension", "1.2.3").href).toBe(
    "https://open-vsx.org/api/moya/extension/1.2.3/file/moya.extension-1.2.3.vsix",
  );
  expect(() => vsixUrl("unknown", "moya.extension", "1.2.3")).toThrow();
  expect(() => vsixUrl("openvsx", "moya/extension", "1.2.3")).toThrow();
});
