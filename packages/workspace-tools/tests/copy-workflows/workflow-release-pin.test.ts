import { describe, expect, it } from "vitest";
import {
  verifyWorkflowRelease,
  pinWorkflowReferences,
} from "../../src/copy-workflows/workflow-release-pin.ts";
describe("workflow release pinning", () => {
  const release = { tag_name: "v1.2.3", draft: false, prerelease: false };
  it("requires a published stable repository tag and commit", () => {
    expect(verifyWorkflowRelease("v1.2.3", release, "a".repeat(40))).toBe(
      "v1.2.3",
    );
    expect(() =>
      verifyWorkflowRelease(
        "v1.2.3",
        { ...release, draft: true },
        "a".repeat(40),
      ),
    ).toThrow();
    expect(() =>
      verifyWorkflowRelease(
        "v1.2.3",
        { ...release, prerelease: true },
        "a".repeat(40),
      ),
    ).toThrow();
    expect(() => verifyWorkflowRelease("v1.2.3", release, "main")).toThrow();
    expect(() =>
      verifyWorkflowRelease("v1.2.4", release, "a".repeat(40)),
    ).toThrow();
  });
  it("changes only upstream uses refs and is idempotent", () => {
    const input =
      "    uses: moyarich/reusable-workflows/.github/workflows/reusable_release.yml@main\n    - uses: 'moyarich/reusable-workflows/actions/setup@main' # setup\n    - uses: actions/checkout@v7\n    # uses: moyarich/reusable-workflows/actions/setup@main\n";
    const expected = input
      .replace("@main\n", "@v1.2.3\n")
      .replace("@main'", "@v1.2.3'");
    expect(pinWorkflowReferences(input, "v1.2.3")).toBe(expected);
    expect(pinWorkflowReferences(expected, "v1.2.3")).toBe(expected);
  });
});
