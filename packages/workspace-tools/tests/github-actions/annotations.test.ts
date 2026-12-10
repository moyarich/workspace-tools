import { expect, test } from "vitest";
import { formatActionAnnotation } from "../../src/github-actions/annotations.js";

test("escapes workflow command data in a single annotation", () => {
  expect(formatActionAnnotation("warning", "100%\r\n::error::injected")).toBe(
    "::warning::100%25%0D%0A::error::injected",
  );
  expect(formatActionAnnotation("error", new Error("failed"))).toBe(
    "::error::failed",
  );
});
