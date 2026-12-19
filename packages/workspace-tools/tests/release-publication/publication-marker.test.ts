import { describe, expect, it } from "vitest";
import { readPublication } from "../../src/release-publication/publication.ts";

const marker = (value: unknown) =>
  "<!-- release-publication:v1 " +
  Buffer.from(JSON.stringify(value)).toString("base64") +
  " -->";
const valid = marker({ schemaVersion: 1, tag: "pkg@1.0.0" });

describe("publication marker parsing", () => {
  it("distinguishes absent metadata from a valid identity", () => {
    expect(readPublication("Curated notes")).toBeNull();
    expect(readPublication(valid)).toMatchObject({
      schemaVersion: 1,
      tag: "pkg@1.0.0",
    });
  });

  it("rejects malformed, unsupported, and duplicate claims", () => {
    for (const body of [
      "<!-- release-publication:v1 !!! -->",
      "<!-- release-publication:v2 abc -->",
      valid + "\n<!-- release-publication:v1 !!! -->",
      valid + "\n" + valid,
      marker(null),
      marker([]),
      marker({ schemaVersion: 2, tag: "pkg@1.0.0" }),
      marker({ schemaVersion: 1 }),
      marker({ schemaVersion: 1, tag: 123 }),
      marker({ schemaVersion: 1, tag: "" }),
      valid.replace(" -->", "= -->"),
    ]) {
      expect(() => readPublication(body)).toThrow();
    }
  });
});
