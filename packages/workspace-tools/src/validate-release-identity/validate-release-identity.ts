/** GitHub release identity validation action adapter. */
import process from "node:process";
import { listGitHubReleases } from "../release-finalize/github-releases.js";
import { findCanonicalRelease } from "../release-finalize/find-canonical-release.js";
import { appendActionOutputs } from "../github-actions/outputs.js";
import { readActionInput } from "../github-actions/environment.js";
import { validateReleaseMarker } from "../release-identity/release-marker.js";

/** Run identity validation using GitHub CLI and GitHub Actions outputs. */
export function runValidateReleaseIdentityAction(): void {
  const tag = readActionInput("release-tag");
  if (!tag) throw new Error("release-tag is required");
  const repository = process.env.GITHUB_REPOSITORY;
  if (!repository || !/^[\w.-]+\/[\w.-]+$/.test(repository))
    throw new Error("Invalid GitHub repository");
  const release = findCanonicalRelease(listGitHubReleases(repository), tag);
  if (!release) {
    if (readActionInput("required") === "true")
      throw new Error("No GitHub Release for tag: " + tag);
    console.log(
      "No release exists for tag " + tag + "; skipping marker validation.",
    );
    return;
  }
  const marker = validateReleaseMarker(release.body || "", {
    tag,
    package: readActionInput("package-name"),
    version: readActionInput("version"),
    target: readActionInput("target"),
  });
  console.log("Release " + tag + " metadata format: " + marker.format);
  if (process.env.GITHUB_OUTPUT)
    appendActionOutputs(process.env.GITHUB_OUTPUT, { format: marker.format });
}
