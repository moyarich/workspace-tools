import { expect, test, vi } from "vitest";
import { createCheckNpmPublicationCommand } from "../../src/release-publication/npm-publication-check-cli";
import { createRecoverVsixCommand } from "../../src/release-publication/recover-vsix-cli";

test("rejects insecure npm registry URLs before reading archives", async () => {
  vi.stubEnv("REGISTRY_URL", "http://example.com");
  try {
    await expect(
      createCheckNpmPublicationCommand().parseAsync(
        ["example", "1.0.0", "missing.tgz"],
        { from: "user" },
      ),
    ).rejects.toThrow("Expected an HTTPS registry URL");
  } finally {
    vi.unstubAllEnvs();
  }
});

test("rejects unsupported VSIX sources before downloading", async () => {
  const command = createRecoverVsixCommand().exitOverride();
  await expect(
    command.parseAsync(
      ["unknown", "publisher.extension", "1.0.0", "", "output.vsix"],
      { from: "user" },
    ),
  ).rejects.toMatchObject({ code: "commander.invalidArgument" });
});
