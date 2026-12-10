import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { createBulkPublishPlanCommand } from "../../src/publish/bulk-publish-plan-cli";

test("bulk publication planning writes all eight matrix outputs for an empty plan", async () => {
  const root = mkdtempSync(join(tmpdir(), "bulk-publish-cli-"));
  try {
    const output = join(root, "output");
    vi.stubEnv("PACKAGES_JSON", JSON.stringify({ included: [] }));
    vi.stubEnv("SELECTOR", "all");
    vi.stubEnv("GITHUB_OUTPUT", output);
    vi.stubEnv("GITHUB_STEP_SUMMARY", join(root, "summary"));
    await createBulkPublishPlanCommand().parseAsync([], { from: "user" });
    const result = readFileSync(output, "utf8");
    expect(result).toContain("count=0\ndepth=0\n");
    for (let level = 0; level < 8; level++)
      expect(result).toContain(`level-${level}={"include":[]}\n`);
  } finally {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});
