import { expect, test, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createExtensionRegistryPolicyCommand } from "../../src/release-publication/extension-registry-policy-cli";

test("rejects unsupported artifact types before reading policy files", async () => {
  const command = createExtensionRegistryPolicyCommand().exitOverride();
  await expect(
    command.parseAsync(["npm", "missing.yml"], { from: "user" }),
  ).rejects.toMatchObject({ code: "commander.invalidArgument" });
});

test("writes selected and required browser registries independently", async () => {
  const root = mkdtempSync(join(tmpdir(), "extension-policy-"));
  try {
    const defaults = join(root, "defaults.yml");
    const output = join(root, "output");
    const summary = join(root, "summary");
    writeFileSync(
      defaults,
      "registries:\n  chrome: { enabled: true, required: true }\n  firefox: { enabled: true, required: false }\n",
    );
    vi.stubEnv("REGISTRIES_FILE", "");
    vi.stubEnv("REGISTRY_SELECTION", "firefox");
    vi.stubEnv("GITHUB_OUTPUT", output);
    vi.stubEnv("GITHUB_STEP_SUMMARY", summary);
    await createExtensionRegistryPolicyCommand().parseAsync(
      ["browser", defaults],
      { from: "user" },
    );
    expect(readFileSync(output, "utf8")).toContain('required-json=["chrome"]');
    expect(readFileSync(output, "utf8")).toContain("selected=firefox");
  } finally {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});
