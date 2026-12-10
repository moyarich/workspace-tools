import { artifactName, type ArtifactType } from "./release-artifact.js";

/** Registry destination recorded in release publication metadata. */
export interface PublicationTarget {
  /** Unique human-readable registry identifier. */
  alias: string;
  /** Optional registry name. */
  registry?: string;
  /** HTTPS registry endpoint. */
  url: string;
  query?: {
    type?: string;
    addonId?: string;
    publisherId?: string;
    extensionId?: string;
  };
  /** Credential source identifier, not the credential itself. */
  tokenSource?: string;
  /** Whether publication must be verified before finalization. Defaults to required. */
  required?: boolean;
}

/** Versioned identity and registry policy for a staged release artifact. */
export interface Publication {
  schemaVersion: number;
  tag: string;
  commit: string;
  package: string;
  version: string;
  targets: PublicationTarget[];
  artifactType?: ArtifactType;
  variant?: string;
}

export interface RegistryDist {
  integrity?: string;
  shasum?: string;
}

export type RegistryResult = boolean | RegistryDist | RegistryDist[];
export interface ArchiveChecksums {
  sha1: string;
  integrity: string;
}

const marker = /<!-- release-publication:v1 ([A-Za-z0-9+/=]+) -->/g;
/**
 * Decode the publication metadata marker from GitHub release notes.
 *
 * @param body - Release body, or null when notes are absent.
 * @returns Decoded metadata, or null when no marker exists.
 * @throws Error if markers are duplicated or the encoded JSON is malformed.
 * @remarks Decoding alone does not validate the publication contract.
 */
export function readPublication(body: string | null = ""): Publication | null {
  const text = body ?? "";
  const claims = [...text.matchAll(/<!--\s*release-publication:/g)];
  if (claims.length > 1) throw Error("Duplicate publication metadata");
  if (!claims.length) return null;
  const matches = [...text.matchAll(marker)];
  if (matches.length !== 1)
    throw Error("Malformed or unsupported publication metadata");
  const encoded = matches[0][1];
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("base64") !== encoded)
    throw Error("Malformed publication metadata encoding");
  const value: unknown = JSON.parse(bytes.toString("utf8"));
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !("schemaVersion" in value) ||
    value.schemaVersion !== 1 ||
    !("tag" in value) ||
    typeof value.tag !== "string" ||
    !value.tag
  )
    throw Error("Invalid publication metadata identity");
  return value as Publication;
}
/**
 * Append publication metadata without replacing an existing identity.
 *
 * @param body - Existing release notes.
 * @param info - Publication metadata to record.
 * @returns Original notes when metadata matches, otherwise notes with a new marker.
 * @throws Error when existing metadata differs.
 */
export function writePublication(body: string, info: Publication) {
  const prior = readPublication(body);
  if (prior && JSON.stringify(prior) !== JSON.stringify(info))
    throw Error("Publication metadata differs; reconcile explicitly");
  if (prior) return body;
  return (
    body +
    "\n\n<!-- release-publication:v1 " +
    Buffer.from(JSON.stringify(info)).toString("base64") +
    " -->\n"
  );
}
/**
 * Validate a release's publication identity and registry policy.
 *
 * @param info - Publication metadata to validate.
 * @param release - GitHub release draft status and actual tag.
 * @returns The validated metadata.
 * @throws Error for invalid identity, artifact, or registry configuration.
 */
export function validatePublication(
  info: Publication,
  release: { draft: boolean; tag_name: string },
) {
  const type = info.artifactType ?? "npm";
  artifactName({
    type,
    name: info.package,
    version: info.version,
    variant: info.variant,
  });
  if (
    info.schemaVersion !== 1 ||
    (release.draft !== true && release.tag_name !== info.tag) ||
    !/^[a-f0-9]{40}$/.test(info.commit) ||
    !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(info.package) ||
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(
      info.version,
    ) ||
    !(type === "npm"
      ? [info.package + "@" + info.version, "v" + info.version].includes(
          info.tag,
        )
      : info.tag === "v" + info.version ||
        info.tag.endsWith("@" + info.version)) ||
    !Array.isArray(info.targets) ||
    !info.targets.length
  )
    throw Error("Invalid release publication metadata");
  const aliases = new Set();
  for (const t of info.targets) {
    const url = new URL(t.url);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(t.alias) ||
      aliases.has(t.alias) ||
      (t.required !== undefined && typeof t.required !== "boolean") ||
      (type === "npm" &&
        (!["npm-token", "github-token", "custom-registry-token"].includes(
          t.tokenSource ?? "",
        ) ||
          (t.query?.type ?? "npm") !== "npm" ||
          (t.tokenSource === "github-token" &&
            url.origin !== "https://npm.pkg.github.com") ||
          (t.tokenSource === "npm-token" &&
            url.origin !== "https://registry.npmjs.org"))) ||
      (type === "vscode" &&
        !["openvsx", "marketplace"].includes(t.query?.type ?? "")) ||
      (type === "browser" &&
        !["chrome", "firefox"].includes(t.query?.type ?? ""))
    )
      throw Error("Invalid publication registry configuration");
    aliases.add(t.alias);
  }
  if (!info.targets.some((target) => target.required !== false))
    throw Error("Publication metadata requires at least one required registry");
  return info;
}
/**
 * Verify npm registry distribution metadata against a local archive.
 *
 * @param dist - Registry metadata, optionally wrapped in a singleton array.
 * @param archive - Expected SHA-1 and integrity checksums.
 * @param alias - Registry identifier used in diagnostics.
 * @returns True when the published archive matches.
 * @throws Error for ambiguous responses, missing checksums, or mismatched content.
 */
export function verifyRegistryDist(
  dist: RegistryResult | null,
  archive: ArchiveChecksums,
  alias: string,
) {
  if (Array.isArray(dist)) {
    if (dist.length !== 1) throw Error("Ambiguous registry response: " + alias);
    dist = dist[0];
  }
  if (
    !dist ||
    typeof dist !== "object" ||
    Array.isArray(dist) ||
    (dist.integrity
      ? typeof dist.integrity !== "string" ||
        dist.integrity !== archive.integrity
      : typeof dist.shasum !== "string" ||
        !dist.shasum ||
        dist.shasum !== archive.sha1)
  )
    throw Error("Published artifact differs or checksum unavailable: " + alias);
  return true;
}
