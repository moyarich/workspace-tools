import { test, expect } from "vitest";
import { verifyExtensionPublication } from "../../src/release-publication/verify-extension-publication.ts";
const response = (data, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => data,
});
const info = { package: "moya.extension", version: "1.2.3" };
test("Open VSX checks exact published identity and version", async () => {
  const target = { alias: "openvsx", query: { type: "openvsx" } };
  expect(
    await verifyExtensionPublication(info, target, {
      fetch: async () =>
        response({ namespace: "moya", name: "extension", version: "1.2.3" }),
    }),
  ).toBe(true);
  expect(
    await verifyExtensionPublication(info, target, {
      fetch: async () =>
        response({ namespace: "moya", name: "extension", version: "1.2.2" }),
    }),
  ).toBe(false);
  expect(
    await verifyExtensionPublication(info, target, {
      fetch: async () => response(null, 404),
    }),
  ).toBe(false);
});
test("Firefox requires a public file, not merely a reviewed submission", async () => {
  const target = {
    alias: "firefox",
    query: { type: "firefox", addonId: "extension@example.org" },
  };
  expect(
    await verifyExtensionPublication(info, target, {
      fetch: async () =>
        response({ version: "1.2.3", file: { status: "public" } }),
    }),
  ).toBe(true);
  expect(
    await verifyExtensionPublication(info, target, {
      fetch: async () =>
        response({ version: "1.2.3", file: { status: "awaiting_review" } }),
    }),
  ).toBe(false);
});
test("Chrome ignores the submitted revision and checks the deployed version", async () => {
  const target = {
    alias: "chrome",
    query: { type: "chrome", publisherId: "123", extensionId: "a".repeat(32) },
  };
  const env = {
    CHROME_CLIENT_ID: "id",
    CHROME_CLIENT_SECRET: "secret",
    CHROME_REFRESH_TOKEN: "refresh",
  };
  const check = (published, submitted) =>
    verifyExtensionPublication(info, target, {
      env,
      fetch: async (url) =>
        url.includes("oauth2")
          ? response({ access_token: "test" })
          : response({
              publishedItemRevisionStatus: {
                distributionChannels: [
                  { crxVersion: published, deployPercentage: 100 },
                ],
              },
              submittedItemRevisionStatus: {
                distributionChannels: [
                  { crxVersion: submitted, deployPercentage: 100 },
                ],
              },
            }),
    });
  expect(await check("1.2.2", "1.2.3")).toBe(false);
  expect(await check("1.2.3", "1.2.4")).toBe(true);
});
test("store failures do not count as pending or published", async () => {
  await expect(
    verifyExtensionPublication(
      info,
      { alias: "openvsx", query: { type: "openvsx" } },
      { fetch: async () => response({}, 503) },
    ),
  ).rejects.toThrow();
});
