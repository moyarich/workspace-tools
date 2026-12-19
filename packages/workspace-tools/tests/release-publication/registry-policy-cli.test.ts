import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { createRegistryPolicyCommand } from "../../src/release-finalize/registry-policy-cli";

test("registry policy command writes selected and required registry targets", async () => {
  const root = mkdtempSync(join(tmpdir(), "registry-policy-"));
  try {
    const defaults = join(root, "defaults.yml");
    const output = join(root, "output");
    const env = join(root, "env");
    writeFileSync(
      defaults,
      "registries:\n  npm:\n    url: https://registry.npmjs.org\n    backend: npm\n",
    );
    vi.stubEnv("CONFIG_FILE", "");
    vi.stubEnv("SELECTION", "npm");
    vi.stubEnv("URL_OVERRIDE", "");
    vi.stubEnv("GITHUB_OUTPUT", output);
    vi.stubEnv("GITHUB_ENV", env);
    await createRegistryPolicyCommand().parseAsync([defaults], {
      from: "user",
    });
    expect(readFileSync(output, "utf8")).toContain("required-targets-json=");
    expect(readFileSync(env, "utf8")).toContain("EFFECTIVE_REGISTRY=npm");
  } finally {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});
