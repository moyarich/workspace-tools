import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createGitCommand } from "../git/command.js";
import {
  findCanonicalRelease,
  type ReleaseCandidate,
} from "../release-finalize/find-canonical-release.js";
import { releaseIdentity } from "../release-identity/release-identity.js";

export interface PackageDraftCandidate {
  name: string;
  directory: string;
}

export interface PackageDraftRelease extends ReleaseCandidate {
  target_commitish: string;
}

/** Select prepared, unpublished workspace drafts without mutating Git or releases. */
export function selectExistingPackageDrafts(
  packages: PackageDraftCandidate[],
  releases: (PackageDraftRelease | PackageDraftRelease[])[],
  selector: string,
  branch: string,
  revision: string,
  cwd = process.cwd(),
  report: (message: string) => void = () => {},
) {
  if (!Array.isArray(packages)) throw Error("Invalid package inventory");
  const selected = [];
  const git = createGitCommand(cwd);
  for (const p of packages) {
    if (selector !== "all" && selector !== p.directory && selector !== p.name)
      continue;
    const manifest = JSON.parse(
      readFileSync(resolve(cwd, p.directory, "package.json"), "utf8"),
    );
    if (manifest.name !== p.name || manifest.private)
      throw Error("Package identity changed: " + p.name);
    if (
      !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(
        manifest.version,
      )
    )
      throw Error("Invalid manifest version: " + p.name);
    const identity = releaseIdentity(
      { directory: p.directory, manifest },
      manifest.version,
      "package-name",
    );
    const tag = identity.tagName;
    const release = findCanonicalRelease(releases, tag);
    if (
      !release?.draft ||
      (release.body || "").includes("<!-- release-publication:v1 ")
    )
      continue;
    if (!Number.isSafeInteger(release.id) || release.id <= 0)
      throw Error("Invalid draft identity: " + tag);
    let targetSha = revision;
    const tagRef = "refs/tags/" + tag;
    if (
      git(["for-each-ref", "--format=%(refname)", tagRef])
        .split("\n")
        .includes(tagRef)
    ) {
      targetSha = git(["rev-parse", "--verify", tagRef + "^{commit}"]);
      const taggedManifest = JSON.parse(
        git(["show", targetSha + ":" + p.directory + "/package.json"]),
      );
      if (
        taggedManifest.name !== p.name ||
        taggedManifest.version !== manifest.version ||
        taggedManifest.private
      ) {
        throw Error(
          "Tagged package identity does not match selected draft: " + tag,
        );
      }
      report(
        "Resuming package preparation from existing tag " +
          tag +
          " at " +
          targetSha,
      );
    }
    if (
      release.target_commitish !== branch &&
      release.target_commitish !== targetSha
    )
      throw Error("Draft targets another branch or revision: " + tag);
    selected.push({
      name: p.name,
      directory: p.directory,
      version: manifest.version as string,
      major: Number(manifest.version.split(".")[0]),
      releaseId: String(release.id),
      releaseTag: tag,
      releaseName: identity.releaseName,
      targetSha,
    });
  }
  return { include: selected, targetSha: git(["rev-parse", "HEAD"]) };
}
