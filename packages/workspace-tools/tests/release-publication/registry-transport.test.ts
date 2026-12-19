import { expect, test } from "vitest";
import {
  npmRegistryErrorCode,
  executeRegistryCommand,
} from "../../src/release-publication/registry-transport.js";
test("recognizes only structured npm error codes", () => {
  expect(
    npmRegistryErrorCode({ stdout: Buffer.from('{"error":{"code":"E404"}}') }),
  ).toBe("E404");
  expect(
    npmRegistryErrorCode({ stderr: "E404", stdout: "invalid" }),
  ).toBeUndefined();
  expect(() =>
    executeRegistryCommand("other", [], {
      cwd: ".",
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  ).toThrow("Unsupported registry command");
});
