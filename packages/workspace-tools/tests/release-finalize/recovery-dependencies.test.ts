import { expect, test, vi } from "vitest";
import { resolveRecoveryPackageIdentity } from "../../src/release-finalize/recovery-dependencies.js";
import type { RecoveryInput } from "../../src/release-finalize/recovery-input.js";

const input: RecoveryInput = {
  root: ".",
  repository: "owner/repo",
  selector: "@owner/pkg",
  matchMode: "package-json",
  exactTag: "",
  customTagPrefix: "",
  dryRun: true,
};
const pkg = {
  name: "@owner/pkg",
  version: "1.2.3",
  directory: "packages/pkg",
  manifestPath: "packages/pkg/package.json",
  changelogPath: "packages/pkg/CHANGELOG.md",
  registry: "https://registry.npmjs.org",
};

test("derives identical canonical identities from current and historical packages", () => {
  const resolvePackage = vi.fn(() => pkg);
  const current = resolveRecoveryPackageIdentity(input, resolvePackage);
  const commit = "a".repeat(40);
  const historical = resolveRecoveryPackageIdentity(
    input,
    resolvePackage,
    commit,
  );
  expect(current).toEqual(historical);
  expect(current.identity.tag).toBe("@owner/pkg@1.2.3");
  expect(resolvePackage).toHaveBeenCalledWith(".", "@owner/pkg", commit);
});

test("honors explicit matching without accepting unrelated release tags", () => {
  const resolvePackage = () => pkg;
  expect(
    resolveRecoveryPackageIdentity(
      {
        ...input,
        matchMode: "exact",
        exactTag: "packages/pkg@1.2.3",
      },
      resolvePackage,
    ).identity.tag,
  ).toBe("packages/pkg@1.2.3");
  expect(() =>
    resolveRecoveryPackageIdentity(
      {
        ...input,
        matchMode: "exact",
        exactTag: "other@1.2.3",
      },
      resolvePackage,
    ),
  ).toThrow("Exact tag must match");
});
