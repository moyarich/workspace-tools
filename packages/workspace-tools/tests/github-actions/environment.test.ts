import { expect, test } from "vitest";
import { readActionInput } from "../../src/github-actions/environment.js";

test("reads native and normalized input keys with explicit precedence", () => {
  expect(
    readActionInput("release-tag", true, { INPUT_RELEASE_TAG: "v1" }),
  ).toBe("v1");
  expect(
    readActionInput("release-tag", true, {
      "INPUT_RELEASE-TAG": "v2",
      INPUT_RELEASE_TAG: "v1",
    }),
  ).toBe("v2");
  expect(readActionInput("optional", false, {})).toBe("");
  expect(() => readActionInput("required", true, {})).toThrow(
    "Missing required input",
  );
});
