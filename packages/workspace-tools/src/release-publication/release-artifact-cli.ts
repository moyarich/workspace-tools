import { Argument, Command } from "commander";
import { readFileSync } from "node:fs";
import {
  artifactName,
  artifactTypes,
  verifyArtifact,
  planPublishedAssetBackfill,
  type ArtifactType,
} from "./release-artifact.js";

/** Create the release artifact naming and verification command. */
export function createReleaseArtifactCommand(): Command {
  const command = new Command("release-artifact").description(
    "Name, verify or plan recovery of a canonical release artifact",
  );
  command
    .command("name")
    .addArgument(new Argument("<type>").choices(Object.keys(artifactTypes)))
    .argument("<name>")
    .argument("<version>")
    .argument("<variant>")
    .action(
      (type: ArtifactType, name: string, version: string, variant: string) => {
        console.log(artifactName({ type, name, version, variant }));
      },
    );
  command
    .command("verify")
    .addArgument(new Argument("<type>").choices(Object.keys(artifactTypes)))
    .argument("<name>")
    .argument("<version>")
    .argument("<variant>")
    .argument("<file>")
    .argument("[digest]")
    .action(
      (
        type: ArtifactType,
        name: string,
        version: string,
        variant: string,
        file: string,
        digest?: string,
      ) => {
        const identity = { type, name, version, variant };
        artifactName(identity);
        console.log(verifyArtifact(file, identity, digest));
      },
    );
  command
    .command("plan-backfill")
    .description("Plan recovery using published release JSON from stdin")
    .argument("<filename>")
    .argument("<digest>")
    .action((filename: string, digest: string) => {
      const release = JSON.parse(readFileSync(0, "utf8"));
      console.log(
        JSON.stringify(planPublishedAssetBackfill(release, filename, digest)),
      );
    });
  return command;
}
