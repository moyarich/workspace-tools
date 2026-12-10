import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { prepareReleaseChangelogs } from "../../src/prepare-release/release-changelog-preparation.js";
import type { ChangesetsPlan } from "../../src/prepare-release/changesets-engine.js";

test("prepares reviewed changelog notes without modifying the plan or workspace", () => {
  const root = mkdtempSync(join(tmpdir(), "release-notes-"));
  try {
    const plan: ChangesetsPlan = {
      packages: [
        {
          name: "sample",
          directory: ".",
          currentVersion: "1.0.0",
          version: "1.1.0",
        },
      ],
      updates: [],
      pending: [],
      dependencyNotes: {},
    };
    const sources = {
      git: () => {
        throw new Error("unexpected git request");
      },
      github: () => "",
      hasGitHubCredentials: () => false,
    };
    const options = {
      changelogs: { sample: { notes: "### Added\n\n- New feature" } },
      outputNotes: false,
    };
    const prepared = prepareReleaseChangelogs(
      root,
      plan,
      { sample: "1.0.0" },
      options,
      sources,
    );
    expect(prepared.updates[0].content).toContain("New feature");
    expect(plan.updates).toEqual([]);
    expect(existsSync(join(root, "CHANGELOG.md"))).toBe(false);
    const rendered = prepareReleaseChangelogs(
      root,
      plan,
      { sample: "1.0.0" },
      { ...options, outputNotes: true },
      sources,
    );
    expect(rendered.changelogs[0].markdown).toContain("New feature");
    expect(rendered.updates).toEqual([]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
