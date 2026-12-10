import { expect, it } from "vitest";
import { writeReleaseMarker } from "../../src/release-identity/release-marker.ts";
import { findCanonicalRelease } from "../../src/release-finalize/find-canonical-release.ts";

it("verifies a GitHub temporary draft identifier using persisted canonical identity", () => {
  const tag = "v0.2.3";
  const body = writeReleaseMarker("Curated notes", {
    package: "example",
    version: "0.2.3",
    tag,
    target: "example",
  });
  const draft = {
    id: 470091134,
    draft: true,
    tag_name: "untagged-example",
    body,
  };
  expect(findCanonicalRelease([draft], tag)).toEqual(draft);
  expect(findCanonicalRelease([draft], "v0.2.4")).toBeNull();
  expect(findCanonicalRelease([{ ...draft, draft: false }], tag)).toBeNull();
  expect(() =>
    findCanonicalRelease([draft, { ...draft, id: 470084875 }], tag),
  ).toThrow(/Ambiguous/);
  expect(body).toContain("Curated notes");
});
