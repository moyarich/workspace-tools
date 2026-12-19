import { describe, expect, it, vi } from "vitest";
import { selectPersistentDraft } from "../../src/release-identity/persistent-draft.ts";

const commit = "a".repeat(40);
const published = { id: 1, tag_name: "v1.2.0", draft: false };
const draft = (version: string, id = 2, branch = "main") => ({
  id,
  tag_name: "untagged-" + id,
  draft: true,
  target_commitish: branch,
  body: "<!-- release-draft-sync:v2\ntag=v" + version + "\n-->",
});
const staged = {
  ...draft("1.3.0"),
  body:
    "<!-- release-publication:v1 " +
    Buffer.from(
      JSON.stringify({
        schemaVersion: 1,
        tag: "v1.3.0",
        version: "1.3.0",
        commit,
      }),
    ).toString("base64") +
    " -->",
};
const options = {
  prefix: "v",
  branch: "main",
  manifest: "",
  verifyBaseline: vi.fn(),
};

describe("persistent draft selection", () => {
  it("leaves published-only releases to normal planning", () => {
    expect(selectPersistentDraft([published], options)).toEqual({});
  });

  it("prefers the exact prepared manifest and ignores older drafts", () => {
    expect(
      selectPersistentDraft(
        [published, draft("1.1.0"), draft("1.2.1", 3), draft("1.3.0", 4)],
        { ...options, manifest: "1.3.0" },
      ),
    ).toEqual({ version: "1.3.0" });
  });

  it("rejects ambiguous or cross-branch drafts", () => {
    expect(() =>
      selectPersistentDraft([draft("1.2.1"), draft("1.3.0", 3)], options),
    ).toThrow("Multiple unpublished drafts");
    expect(() =>
      selectPersistentDraft([draft("1.2.1", 2, "other")], options),
    ).toThrow("another branch");
  });

  it("verifies a staged baseline and preserves an advanced manifest", () => {
    const verifyBaseline = vi.fn();
    expect(
      selectPersistentDraft([published, staged], {
        ...options,
        manifest: "1.4.0",
        verifyBaseline,
      }),
    ).toEqual({ version: "1.4.0", baselineTag: "v1.3.0", baselineSha: commit });
    expect(verifyBaseline).toHaveBeenCalledWith("v1.3.0", commit);
    expect(selectPersistentDraft([staged], options).version).toBe("1.3.1");
  });

  it("prefers a published release over a staged duplicate", () => {
    const verifyBaseline = vi.fn();
    expect(
      selectPersistentDraft(
        [staged, { id: 3, tag_name: "v1.3.0", draft: false }],
        { ...options, verifyBaseline },
      ),
    ).toEqual({});
    expect(verifyBaseline).not.toHaveBeenCalled();
  });

  it("rejects ambiguous staged baselines", () => {
    expect(() =>
      selectPersistentDraft([staged, { ...staged, id: 3 }], options),
    ).toThrow("Ambiguous staged baseline");
  });

  it("rejects a scoped draft claim even if publication metadata names another scope", () => {
    expect(() =>
      selectPersistentDraft(
        [
          {
            ...staged,
            body:
              staged.body +
              "\n<!-- release-draft-sync:v2\ntag=other@1.3.0\n-->",
          },
        ],
        { ...options, prefix: "other@" },
      ),
    ).toThrow("Conflicting release identity");
  });

  it("fails closed on a changed baseline or conflicting identity", () => {
    expect(() =>
      selectPersistentDraft([staged], {
        ...options,
        verifyBaseline() {
          throw Error("Staged baseline tag changed");
        },
      }),
    ).toThrow("Staged baseline tag changed");
    expect(() =>
      selectPersistentDraft(
        [{ ...staged, body: staged.body + "\n" + draft("1.4.0").body }],
        options,
      ),
    ).toThrow("Conflicting release identity");
  });
});
