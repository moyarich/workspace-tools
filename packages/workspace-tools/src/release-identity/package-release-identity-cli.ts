import { Command } from "commander";
import { readFileSync } from "node:fs";
import { releaseIdentity } from "./release-identity.js";

interface ReleasePackage {
  name: string;
  directory: string;
  version: string;
  releaseTag?: string;
}

function identity(pkg: ReleasePackage) {
  return releaseIdentity(
    { directory: pkg.directory, manifest: pkg },
    pkg.version,
    "package-name",
  );
}

/** Create commands for canonical package release identities and matrices. */
export function createPackageReleaseIdentityCommand(): Command {
  const command = new Command("package-release-identity");
  command
    .command("resolve")
    .argument("<name>")
    .argument("<directory>")
    .argument("<version>")
    .action((name: string, directory: string, version: string) => {
      console.log(JSON.stringify(identity({ name, directory, version })));
    });
  command
    .command("approved-matrix")
    .description("Read validated package records from stdin")
    .action(() => {
      const packages = JSON.parse(readFileSync(0, "utf8")) as ReleasePackage[];
      console.log(
        "matrix=" +
          JSON.stringify({
            include: packages.map((pkg) => ({
              ...pkg,
              identity: identity(pkg),
            })),
          }),
      );
    });
  command
    .command("prepared-packages")
    .argument("<manifest-file>")
    .action((file: string) => {
      const { packages } = JSON.parse(readFileSync(file, "utf8")) as {
        packages: ReleasePackage[];
      };
      console.log(
        JSON.stringify(
          packages.map((pkg) => {
            const resolved = identity(pkg);
            return {
              ...pkg,
              major: Number(pkg.version.split(".")[0]),
              releaseTag: pkg.releaseTag || resolved.tagName,
              releaseName: resolved.releaseName,
            };
          }),
        ),
      );
    });
  return command;
}
