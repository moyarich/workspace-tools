import { describe, expect, it } from "vitest";
import {
  publicationChangelogSection,
  resolvePublicationContent,
} from "../../src/release-publication/publication-content.ts";
describe("publication content", () => {
  const changelog =
    "## [Unreleased]\nNew\n## [1.2.3] - 2026-12-05\nReviewed\n## [1.2.2]\nOld";
  it("selects only the exact reviewed version with its heading", () => {
    expect(publicationChangelogSection(changelog, "1.2.3")).toBe(
      "## [1.2.3] - 2026-12-05\nReviewed",
    );
    expect(publicationChangelogSection(changelog, "1.2.4")).toBe("");
    expect(publicationChangelogSection("## [1x2x3]\nWrong", "1.2.3")).toBe("");
    expect(publicationChangelogSection("## 1.2.3\r\nNotes", "1.2.3")).toBe(
      "## 1.2.3\nNotes",
    );
    expect(
      publicationChangelogSection(
        "~~~md\n## [1.2.3]\nFake\n~~~\n## [1.2.3]\nReal",
        "1.2.3",
      ),
    ).toBe("## [1.2.3]\nReal");
  });
  it("preserves existing release content above explicit overrides and changelog", () => {
    const options = { changelog, version: "1.2.3", override: "Override" };
    expect(resolvePublicationContent(options).source).toBe("override");
    expect(
      resolvePublicationContent({ ...options, existingDraftBody: "Draft\n" }),
    ).toMatchObject({ source: "existing-draft", content: "Draft\n" });
    expect(
      resolvePublicationContent({ ...options, existingDraftBody: "" }).content,
    ).toBe("");
    expect(resolvePublicationContent({ ...options, override: "" }).source).toBe(
      "changelog",
    );
    expect(() =>
      resolvePublicationContent({ ...options, version: "9.9.9", override: "" }),
    ).toThrow();
  });
});
