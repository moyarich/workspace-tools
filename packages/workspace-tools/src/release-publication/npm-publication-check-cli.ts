import { Command } from "commander";
import { readFileSync } from "node:fs";
import { archiveChecksums, verifyArtifact } from "./release-artifact.ts";
import { verifyRegistryDist, type RegistryDist } from "./publication.ts";
import { queryNpmField } from "./npm-registry.ts";

/** Create the canonical npm publication check command. */
export function createCheckNpmPublicationCommand(): Command {
  return new Command("check-npm-publication")
    .description(
      "Compare a canonical npm archive with registry publication evidence",
    )
    .argument("<name>")
    .argument("<version>")
    .argument("<file>")
    .action((name: string, version: string, file: string) => {
      const { REGISTRY_URL: registryUrl, REGISTRY_TOKEN: token } = process.env;
      if (!registryUrl || new URL(registryUrl).protocol !== "https:")
        throw Error("Expected an HTTPS registry URL");
      try {
        verifyArtifact(file, { type: "npm", name, version });
      } catch (error) {
        throw Error("Canonical artifact identity mismatch", { cause: error });
      }
      const result = queryNpmField(
        { name, version },
        { url: registryUrl, token },
        "dist",
      );
      if (result === null) {
        console.log("missing");
      } else {
        const dist = (
          Array.isArray(result) && result.length === 1 ? result[0] : result
        ) as RegistryDist;
        if (!dist?.integrity && !dist?.shasum) {
          console.log("unverified");
        } else {
          const checksums = archiveChecksums(readFileSync(file));
          let state = "identical";
          try {
            verifyRegistryDist(dist, checksums, registryUrl);
          } catch {
            state = "different";
          }
          console.log(state);
        }
      }
    });
}
