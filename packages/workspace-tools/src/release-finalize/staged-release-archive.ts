import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  verifyArtifact,
  verifyNpmZip,
  archiveChecksums,
  type ReleaseAsset,
} from "../release-publication/release-artifact.js";
import type { Publication } from "../release-publication/publication.js";

export type StagedArchiveDownload = (asset: ReleaseAsset) => Buffer;

/** Verify a downloaded staged archive and any companion against recorded identity. */
export function verifyStagedReleaseArchive(
  asset: ReleaseAsset,
  info: Publication,
  download: StagedArchiveDownload,
  companionAssets?: ReleaseAsset[],
  progress: (message: string) => void = () => {},
) {
  const dir = mkdtempSync(join(tmpdir(), "release-archive-"));
  try {
    const file = join(dir, "package.tgz");
    const bytes = download(asset);
    writeFileSync(file, bytes);
    const digest = "sha256:" + createHash("sha256").update(bytes).digest("hex");
    progress(
      "  Archive #" +
        asset.id +
        ": downloaded " +
        bytes.length +
        " bytes; expected " +
        asset.digest +
        "; calculated " +
        digest,
    );
    if (
      asset.digest !== digest ||
      (asset.size !== undefined && asset.size !== bytes.length)
    )
      throw Error("Release archive digest mismatch");
    verifyArtifact(
      file,
      {
        type: info.artifactType ?? "npm",
        name: info.package,
        version: info.version,
        variant: info.variant,
      },
      asset.digest ?? undefined,
    );
    if (companionAssets) {
      const companions = companionAssets.filter(
        (other) => other.id !== asset.id,
      );
      if (companions.length > 1) throw Error("Ambiguous companion archive");
      for (const companion of companions) {
        if (
          companion.state !== "uploaded" ||
          companion.name !== asset.name.replace(/\.tgz$/, ".zip")
        )
          throw Error("Cannot verify companion asset: " + companion.name);
        const zip = download(companion);
        const zipDigest =
          "sha256:" + createHash("sha256").update(zip).digest("hex");
        if (zip.length !== companion.size || zipDigest !== companion.digest)
          throw Error("Companion ZIP digest or size mismatch");
        const zipPath = join(dir, "package.zip");
        writeFileSync(zipPath, zip);
        verifyNpmZip(file, zipPath);
      }
    }
    return archiveChecksums(bytes);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
