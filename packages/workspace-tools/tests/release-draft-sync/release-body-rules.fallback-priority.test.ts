import { describe, expect, it } from "vitest";
import { reconcileReleaseBody } from "../../src/release-draft-sync/release-body-rules.ts";

const generatedBody =
  "### Features\n\n- Generated feature <!-- release-draft-sync:pr=42 -->";
const curatedNotes = "## Release notes\n\n- Curated improvement";
const commitNotes = "- Scoped commit (abc123)";
const existingBody =
  "<!-- release-draft-sync:target=example -->\n<!-- release-draft-sync:seed-sha=original source=changelog -->\nManual release notes";

const base = {
  existingBody: "",
  curatedNotes: "",
  generatedBody: "",
  commitNotes: "",
  targetKey: "example",
  seedSha: "abc123",
};

describe("release notes fallback priority", () => {
  it("1. preserves existing notes and appends unseen PR entries", () => {
    const inputs = {
      ...base,
      existingBody,
      curatedNotes,
      generatedBody,
      commitNotes,
    };
    const body = reconcileReleaseBody(inputs);
    expect(body).toContain("Manual release notes");
    expect(body).toContain("seed-sha=original");
    expect(body).toContain("Generated feature");
    expect(body).not.toContain("Curated improvement");
    expect(body).not.toContain("Scoped commit");
    expect(reconcileReleaseBody({ ...inputs, existingBody: body })).toBe(body);
  });

  it("2. seeds a new draft with version-specific curated notes", () => {
    const body = reconcileReleaseBody({
      ...base,
      curatedNotes,
      generatedBody,
      commitNotes,
    });
    expect(body).toContain("Curated improvement");
    expect(body).toContain("source=changelog");
    expect(body).not.toContain("Generated feature");
    expect(body).not.toContain("Scoped commit");
  });

  it("3. prefers meaningful native notes over commit history", () => {
    const body = reconcileReleaseBody({ ...base, generatedBody, commitNotes });
    expect(body).toContain("Generated feature");
    expect(body).toContain("source=release-drafter");
    expect(body).not.toContain("Scoped commit");
  });

  it("4. falls back to scoped commit notes when native notes are empty", () => {
    const body = reconcileReleaseBody({
      ...base,
      generatedBody: "## Release notes\n\n- No changes.",
      commitNotes,
    });
    expect(body).toContain("Scoped commit");
    expect(body).toContain("source=commits");
    expect(body).not.toContain("No changes.");
  });

  it("5. reports missing notes without inventing an entry", () => {
    const body = reconcileReleaseBody({
      ...base,
      generatedBody: "## Release notes\n\n- No changes.",
    });
    expect(body).toContain("source=missing");
    expect(body).not.toContain("No changes.");
  });
});
