import { expect, test } from "vitest";
import { draftPlanningPackages } from "../../src/prepare-release/draft-planning-packages.ts";
import type { WorkspacePackage } from "../../src/workspace/workspace.ts";

function pkg(
  name: string,
  dependencies: Record<string, string> = {},
): WorkspacePackage {
  return {
    directory: "packages/" + name,
    file: "packages/" + name + "/package.json",
    manifest: { name, version: "0.1.0", dependencies },
  };
}

test("draft scope excludes unrelated registry packages and keeps transitive dependents", () => {
  const core = pkg("core");
  const addon = pkg("addon", { core: "^0.1.0" });
  const app = pkg("app", { addon: "^0.1.0" });
  const unrelated = pkg("unrelated");
  expect(draftPlanningPackages([core, addon, app, unrelated], [addon])).toEqual(
    [core, addon, app],
  );
});
