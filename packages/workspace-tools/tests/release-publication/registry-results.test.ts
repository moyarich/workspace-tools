import { describe, expect, it } from "vitest";
import { aggregateRegistryResults } from "../../src/release-publication/registry-results.ts";

const targets = [{ alias: "npm" }, { alias: "github" }];
const row = (registryAlias: string, status: string) => ({
  registryAlias,
  status,
  operation: "publish",
});

describe("registry publication results", () => {
  it("preserves selected registry attempt status and completion semantics", () => {
    for (const [statuses, status, canPublish, fullyPublished] of [
      [["success", "skipped"], "success", true, true],
      [["skipped", "skipped"], "skipped", true, true],
      [["staged", "success"], "staged", true, false],
      [["preview", "success"], "success", true, false],
      [["blocked", "staged"], "blocked", false, false],
      [["failed", "blocked"], "failed", false, false],
    ] as const) {
      expect(
        aggregateRegistryResults(targets, [
          row("npm", statuses[0]),
          row("github", statuses[1]),
        ]),
      ).toMatchObject({ status, canPublish, fullyPublished });
    }
  });

  it("distinguishes verified existing versions from unverified skips", () => {
    expect(
      aggregateRegistryResults(targets, [
        { ...row("npm", "skipped"), evidence: "identical" },
        { ...row("github", "skipped"), evidence: "different" },
      ]),
    ).toMatchObject({
      status: "skipped",
      verifiedExistingAliases: ["npm"],
      unverifiedExistingAliases: ["github"],
    });
    expect(
      aggregateRegistryResults(targets, [
        row("npm", "skipped"),
        row("github", "success"),
      ]).unverifiedExistingAliases,
    ).toEqual(["npm"]);
    expect(() =>
      aggregateRegistryResults(targets, [
        { ...row("npm", "success"), evidence: "identical" },
        row("github", "success"),
      ]),
    ).toThrow();
  });

  it("rejects missing, duplicate, unexpected and malformed results", () => {
    const npm = row("npm", "success");
    const github = row("github", "success");
    for (const results of [
      [],
      [npm],
      [npm, npm],
      [npm, row("other", "success")],
      [npm, row("github", "unknown")],
      [npm, { ...github, operation: "delete" }],
      [npm, { ...github, reason: 123 }],
      [npm, null],
    ]) {
      expect(() => aggregateRegistryResults(targets, results)).toThrow(
        "Registry results contain missing, duplicate, unexpected or invalid records",
      );
    }
    expect(() => aggregateRegistryResults([], [])).toThrow();
    expect(() =>
      aggregateRegistryResults([targets[0], targets[0]], [npm, npm]),
    ).toThrow();
  });
});
