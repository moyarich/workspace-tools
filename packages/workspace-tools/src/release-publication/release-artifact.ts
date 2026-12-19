import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { list } from "tar";
import { unzipSync } from "fflate";

/**
 * Compute npm-compatible checksums for archive bytes.
 * @param bytes - Complete archive contents.
 * @returns Hexadecimal SHA-1 and base64 SHA-512 subresource integrity string.
 */
export function archiveChecksums(bytes: Buffer) {
  return {
    sha1: createHash("sha1").update(bytes).digest("hex"),
    integrity: "sha512-" + createHash("sha512").update(bytes).digest("base64"),
  };
}

/**
 * Canonical package or extension identity used for naming and verifying release archives.
 */
export interface ArtifactIdentity {
  type: ArtifactType;
  name: string;
  version: string;
  variant?: string;
}

/**
 * GitHub release asset metadata used to decide whether an existing archive can be reused.
 */
export interface ReleaseAsset {
  id: number;
  name: string;
  digest?: string | null;
  size?: number;
  state: string;
}

/**
 * Supported release artifact types and their canonical filename extensions.
 */
export const artifactTypes = Object.freeze({
  npm: ".tgz",
  vscode: ".vsix",
  browser: ".zip",
});

/**
 * Artifact format accepted by the release publication pipeline.
 */
export type ArtifactType = keyof typeof artifactTypes;

/**
 * Construct a canonical artifact filename from validated package identity.
 * @param identity - Artifact type, package name, version, and optional variant.
 * @returns Filename with the correct extension and normalized npm scope.
 * @throws Error for unsupported formats or malformed identity fields.
 */
export function artifactName({
  type,
  name,
  version,
  variant = "",
}: ArtifactIdentity) {
  if (!Object.hasOwn(artifactTypes, type))
    throw Error("Unsupported artifact type");
  if (!/^(?:@[a-z0-9._-]+\/)?[a-z0-9][a-z0-9._-]*$/i.test(name))
    throw Error("Invalid artifact identity");
  if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:[+-][a-z0-9.+-]+)?$/i.test(version))
    throw Error("Invalid artifact version");
  if (variant && !/^[a-z0-9][a-z0-9-]*$/.test(variant))
    throw Error("Invalid artifact variant");
  return (
    name.replace(/^@/, "").replace("/", "-") +
    "-" +
    version +
    (variant ? "-" + variant : "") +
    artifactTypes[type]
  );
}

/**
 * Plan attachment of an archive to an already published release without replacing existing assets.
 * @param release - Published release metadata, including assets and mutability.
 * @param filename - Expected canonical asset name.
 * @param digest - Independently recorded SHA-256 digest prefixed with sha256:.
 * @returns A reuse action with the existing asset ID, or an attach action.
 * @throws Error for ambiguous assets, mismatched digests, drafts, or unknown or immutable release state when attachment is needed.
 */
export function planPublishedAssetBackfill(
  release: { draft: boolean; assets?: ReleaseAsset[]; immutable?: boolean },
  filename: string,
  digest: string,
) {
  if (!/^sha256:[a-f0-9]{64}$/.test(digest))
    throw Error("An independently recorded SHA-256 digest is required");
  if (release.draft !== false)
    throw Error("Published asset backfill requires a published release");
  const matches = (release.assets ?? []).filter(
    (asset) => asset.name === filename,
  );
  if (matches.length > 1) throw Error("Ambiguous canonical asset");
  if (matches.length === 1) {
    const asset = matches[0];
    if (asset.state !== "uploaded" || asset.digest !== digest)
      throw Error("Existing canonical asset differs; refusing replacement");
    return { action: "reuse", assetId: asset.id };
  }
  if (release.immutable !== false)
    throw Error("Release is immutable or mutability is unknown");
  return { action: "attach" };
}

/** Read regular npm package entries without extracting them to disk. */
function readNpmEntries(file: string): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  list({
    file,
    sync: true,
    strict: true,
    onReadEntry(entry) {
      if (entry.type === "Directory") return;
      if (entry.type !== "File" && entry.type !== "OldFile")
        throw Error("Unsupported npm archive entry");
      if (!entry.path.startsWith("package/"))
        throw Error("Invalid npm archive path");
      const name = entry.path.slice("package/".length);
      if (
        !name ||
        name.includes("\\") ||
        name
          .split("/")
          .some((part) => !part || part === "." || part === "..") ||
        files.has(name)
      )
        throw Error("Invalid or duplicate npm archive path");
      const chunks: Buffer[] = [];
      entry.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
      entry.on("end", () => files.set(name, Buffer.concat(chunks)));
    },
  });
  return files;
}

/**
 * Verify archive digest and embedded manifest identity without unpacking to disk.
 * @param file - Archive path.
 * @param identity - Expected artifact type, name, and version.
 * @param digest - Optional independently recorded SHA-256 digest.
 * @returns Actual SHA-256 digest prefixed with sha256:.
 * @throws Error for mismatched identity, digest, invalid manifest, or archive command failure.
 * @remarks Archives are read in-process without external commands.
 */
export function verifyArtifact(
  file: string,
  identity: ArtifactIdentity,
  digest?: string,
) {
  const actual =
    "sha256:" + createHash("sha256").update(readFileSync(file)).digest("hex");
  if (digest && actual !== digest)
    throw Error("Canonical artifact digest mismatch");
  const entry =
    identity.type === "npm"
      ? "package/package.json"
      : identity.type === "vscode"
        ? "extension/package.json"
        : "manifest.json";
  const bytes =
    identity.type === "npm"
      ? (readNpmEntries(file).get("package.json") ?? Buffer.alloc(0))
      : Buffer.from(
          unzipSync(readFileSync(file), {
            filter: (item) => item.name === entry,
          })[entry] ?? [],
        );
  const manifest = JSON.parse(bytes.toString("utf8"));
  if (manifest.version !== identity.version)
    throw Error("Artifact version mismatch");
  if (identity.type === "npm" && manifest.name !== identity.name)
    throw Error("Artifact name mismatch");
  if (
    identity.type === "vscode" &&
    manifest.publisher + "." + manifest.name !== identity.name
  )
    throw Error("Extension identity mismatch");
  if (
    identity.type === "browser" &&
    (!manifest.manifest_version || typeof manifest.name !== "string")
  )
    throw Error("Invalid browser manifest");
  return actual;
}

/**
 * Compare a companion ZIP against a registry-verified npm tarball.
 * @param tarball - Canonical npm .tgz path.
 * @param zip - Companion ZIP path, with the package/ prefix removed.
 * @throws Error if paths, contents, or archive structure differ.
 */
export function verifyNpmZip(tarball: string, zip: string) {
  try {
    const expected = readNpmEntries(tarball);
    const seen = new Set<string>();
    const actual = unzipSync(readFileSync(zip), {
      filter(entry) {
        if (entry.name.endsWith("/")) return false;
        if (seen.has(entry.name)) throw Error("Duplicate ZIP entry");
        seen.add(entry.name);
        const bytes = expected.get(entry.name);
        if (!bytes || bytes.length !== entry.originalSize)
          throw Error("Unexpected ZIP entry");
        return true;
      },
    });
    if (seen.size !== expected.size)
      throw Error("Companion ZIP entries differ");
    for (const [name, bytes] of expected) {
      if (!Object.hasOwn(actual, name) || !bytes.equals(actual[name]))
        throw Error("Companion ZIP contents differ");
    }
  } catch (error) {
    throw Error(
      "Companion ZIP contents could not be matched to the npm tarball",
      { cause: error },
    );
  }
}
