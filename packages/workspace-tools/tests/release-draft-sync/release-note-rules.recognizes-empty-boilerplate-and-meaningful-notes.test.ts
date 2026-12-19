import { describe, expect, it } from "vitest";
import { hasMeaningfulGeneratedBody } from "../../src/release-draft-sync/release-note-rules.ts";
const firstReleaseBoilerplate =
  "<!-- release-draft-sync:candidate package=@example/mdx -->\n\n## Release notes\n\n## Install\n\n```sh\nnpm install @example/mdx@0.1.0\n```\n\n---\n> [!WARNING]\n> Release Drafter could not find a previous **published release** for `example/repo`. This draft was created **without a comparison baseline**.\n\n> [!IMPORTANT]\n> Treat this draft as a manual starting point.\n> Review the proposed version, tag, and notes before publishing.\n\nIf you did not expect this to happen, [open an issue](https://github.com/release-drafter/release-drafter/issues/new?template=previous-published-release-not-found.yml).\n\n---\n";

describe("pure release-note rules", () => {
  it("recognizes empty boilerplate and meaningful notes", () => {
    expect(hasMeaningfulGeneratedBody("### Changes\n- No changes.")).toBe(
      false,
    );
    expect(
      hasMeaningfulGeneratedBody("### Changes\n- Fix workflow dispatch"),
    ).toBe(true);
  });
  it("ignores native first-release warnings and package install boilerplate", () => {
    expect(hasMeaningfulGeneratedBody(firstReleaseBoilerplate)).toBe(false);
    expect(
      hasMeaningfulGeneratedBody(
        firstReleaseBoilerplate.replaceAll("\\n", "\\r\\n"),
      ),
    ).toBe(false);
    expect(
      hasMeaningfulGeneratedBody(
        firstReleaseBoilerplate + "\\n- Add MDX support",
      ),
    ).toBe(true);
    expect(
      hasMeaningfulGeneratedBody(
        "- No changes to public API; improve internals",
      ),
    ).toBe(true);
  });
});
