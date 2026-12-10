import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("allows typed imports of compiled implementation and CLI modules", () => {
  const pkg = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  expect(pkg.exports).toEqual({
    ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
    "./schemas/*": "./dist/schemas/*",
    "./*": { types: "./dist/*.d.ts", import: "./dist/*.js" },
  });
});

test("constructs independent root commands without parsing process arguments", async () => {
  const { createRootCliCommand } = await import("../src/bin/cli-entries.js");
  const first = createRootCliCommand();
  const second = createRootCliCommand();
  expect(first.name()).toBe("workspace-tools");
  expect(first).not.toBe(second);
  const names = first.commands.map((command) => command.name());
  expect(names).toContain("release-artifact");
  expect(new Set(names).size).toBe(names.length);
  expect(second.commands.map((command) => command.name())).toEqual(names);
  for (const [index, command] of first.commands.entries()) {
    expect(command).not.toBe(second.commands[index]);
    expect(command.args).toEqual([]);
  }
});

test("standalone command factories create independent unparsed commands", async () => {
  const api = await import("../src/index.js");
  for (const [factory, name] of [
    [api.createWorkspaceCheckJsdocCommand, "workspace-check-jsdoc"],
    [api.createWorkspaceDependencyCheckCommand, "workspace-dependency-check"],
    [api.createDiscoverPackagesCommand, "discover-packages"],
    [api.createWorkspacePackageLockCommand, "workspace-package-lock"],
    [api.createWorkspacePublishCommand, "workspace-publish"],
    [api.createWorkspaceReleaseCommand, "workspace-release"],
    [api.createWorkspaceApprovedReleaseCommand, "workspace-approved-release"],
    [api.createSimVersionResolverCommand, "sim-version-resolver"],
    [api.createIssueDependencyTreeCommand, "issue-dependency-tree"],
    [api.createWorkspacePrepareReleaseCommand, "workspace-prepare-release"],
    [api.createWorkspaceReleaseIdentityCommand, "workspace-release-identity"],
  ] as const) {
    const first = factory();
    const second = factory();
    expect(first.name()).toBe(name);
    expect(first).not.toBe(second);
    expect(first.args).toEqual([]);
    expect(second.args).toEqual([]);
  }
});

test("root and standalone recovery identity commands share a single argument contract", async () => {
  const {
    createRootCliCommand,
    createWorkspaceReleaseIdentityCommand,
    createRecoveryIdentityCommand,
  } = await import("../src/index.js");
  const canonical = createRecoveryIdentityCommand();
  for (const program of [
    createRootCliCommand(),
    createWorkspaceReleaseIdentityCommand(),
  ]) {
    const command = program.commands.find(
      (candidate) => candidate.name() === "recovery-identity",
    );
    expect(command).toBeDefined();
    expect(command).not.toBe(canonical);
    expect(
      command?.registeredArguments.map((arg) => [arg.name(), arg.required]),
    ).toEqual(
      canonical.registeredArguments.map((arg) => [arg.name(), arg.required]),
    );
    expect(command?.options.map((option) => option.flags)).toEqual(
      canonical.options.map((option) => option.flags),
    );
  }
});
