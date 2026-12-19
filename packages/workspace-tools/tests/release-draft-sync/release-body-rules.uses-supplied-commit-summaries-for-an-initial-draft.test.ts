import { describe, expect, it } from "vitest";
import { reconcileReleaseBody } from "../../src/release-draft-sync/release-body-rules.ts";

const firstReleaseBoilerplate =
  "<!-- release-draft-sync:candidate package=@example/mdx -->\n\n## Release notes\n\n## Install\n\n```sh\nnpm install @example/mdx@0.1.0\n```\n\n---\n> [!WARNING]\n> Release Drafter could not find a previous **published release** for `example/repo`. This draft was created **without a comparison baseline**.\n\n> [!IMPORTANT]\n> Treat this draft as a manual starting point.\n> Review the proposed version, tag, and notes before publishing.\n\nIf you did not expect this to happen, [open an issue](https://github.com/release-drafter/release-drafter/issues/new?template=previous-published-release-not-found.yml).\n\n---\n";

const inputs = {
  existingBody: "",
  generatedBody: "",
  curatedNotes: "",
  commitNotes: "",
  targetKey: "root",
  seedSha: "abc123",
};

describe("pure release body selection", () => {
  it("uses supplied commit summaries for an initial draft", () => {
    const body = reconcileReleaseBody({
      ...inputs,
      commitNotes: "- Ship workflow (abc)",
    });
    expect(body).toContain("Ship workflow (abc)");
    expect(body).toContain("source=commits");
  });
  it("falls back to commit history when native first-release output is boilerplate", () => {
    const body = reconcileReleaseBody({
      ...inputs,
      generatedBody: firstReleaseBoilerplate,
      commitNotes: "- Add MDX support (abc)",
    });
    expect(body).toContain("Add MDX support (abc)");
    expect(body).toContain("source=commits");
    expect(body).not.toContain("without a comparison baseline");
  });
});
