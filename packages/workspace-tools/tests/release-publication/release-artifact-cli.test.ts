import { expect, test, vi } from "vitest";
import { createReleaseArtifactCommand } from "../../src/release-publication/release-artifact-cli";
import { artifactName } from "../../src/release-publication/release-artifact";

test("names an npm artifact through the canonical command", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    await createReleaseArtifactCommand().parseAsync(
      ["name", "npm", "example", "1.0.0", ""],
      { from: "user" },
    );
    expect(log).toHaveBeenCalledWith(
      artifactName({ type: "npm", name: "example", version: "1.0.0" }),
    );
  } finally {
    log.mockRestore();
  }
});

test("rejects unsupported artifact types before verification", async () => {
  const command = createReleaseArtifactCommand();
  command.exitOverride();
  for (const child of command.commands) child.exitOverride();
  await expect(
    command.parseAsync(
      ["verify", "unknown", "example", "1.0.0", "", "missing"],
      { from: "user" },
    ),
  ).rejects.toMatchObject({ code: "commander.invalidArgument" });
});
