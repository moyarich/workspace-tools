import { expect, test } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  appendActionOutputs,
  serializeActionOutputs,
} from "../../src/github-actions/outputs.js";

test("serializes action names, empty values and embedded equals", () => {
  expect(
    serializeActionOutputs({
      "package-version": "1.0.0",
      empty: "",
      token_value: "a=b",
    }),
  ).toBe("package-version=1.0.0\nempty=\ntoken_value=a=b\n");
});

test("rejects an entire invalid batch before writing any output", () => {
  const root = mkdtempSync(join(tmpdir(), "action-outputs-"));
  try {
    const path = join(root, "output");
    writeFileSync(path, "existing=true\n");
    expect(() =>
      appendActionOutputs(path, { valid: "true", invalid: "x\nother=true" }),
    ).toThrow("Invalid action output");
    expect(readFileSync(path, "utf8")).toBe("existing=true\n");
    appendActionOutputs(path, { valid: "true" });
    expect(readFileSync(path, "utf8")).toBe("existing=true\nvalid=true\n");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
