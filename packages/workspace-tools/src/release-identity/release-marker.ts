/**
 * Canonical identity persisted in a GitHub release body.
 */
export interface ReleaseMarkerIdentity {
  /** Package name stored in the marker. */
  package: string;
  /** Canonical release version. */
  version: string;
  /** Canonical Git tag. */
  tag: string;
  /** Release target identifier. */
  target: string;
  /** Optional original seed commit SHA. */
  "seed-sha"?: string;
  /** Optional provenance label. */
  source?: string;
}

/** Parsed canonical, legacy, or missing release identity marker. */
export type ReleaseMarker =
  | ({ format: "v2" } & ReleaseMarkerIdentity)
  | { format: "legacy"; target?: string; "seed-sha"?: string; source?: string }
  | { format: "none" };

const versionedMarker = /<!--\s*release-draft-sync:(v\d+)\b([\s\S]*?)-->/g;
const legacyTarget = /<!--\s*release-draft-sync:target=([^\s>]+)\s*-->/;
const legacySeed =
  /<!--\s*release-draft-sync:seed-sha=([^\s>]+)(?:\s+source=([^\s>]+))?\s*-->/;
const fields = ["package", "version", "tag", "target", "seed-sha", "source"];

type ParsedMarker = Exclude<ReleaseMarker, { format: "none" }>;
type MarkerParser = (content: string) => ParsedMarker;

function parseV2(content: string): Extract<ParsedMarker, { format: "v2" }> {
  const data: Record<string, string> = {};
  for (const line of content.trim().split("\n")) {
    const at = line.indexOf("=");
    if (at < 1) throw new Error("Invalid release identity field: " + line);
    const key = line.slice(0, at),
      value = line.slice(at + 1);
    if (!fields.includes(key) || key in data || !value) {
      throw new Error("Invalid or duplicate identity field: " + key);
    }
    data[key] = value;
  }
  for (const key of fields.slice(0, 4)) {
    if (!data[key]) throw new Error("Missing release identity field: " + key);
  }
  return { format: "v2", ...data } as Extract<ParsedMarker, { format: "v2" }>;
}

function parseLegacy(
  body: string,
): Extract<ParsedMarker, { format: "legacy" }> | null {
  const target = body.match(legacyTarget)?.[1];
  const seed = body.match(legacySeed);
  return target || seed
    ? { format: "legacy", target, "seed-sha": seed?.[1], source: seed?.[2] }
    : null;
}

const parsers: Record<string, MarkerParser> = {
  v2: parseV2,
};

function readVersionedMarker(body: string): [string, string] | null {
  const matches = [...body.matchAll(versionedMarker)];
  if (matches.length > 1)
    throw new Error("Multiple release identity markers found.");
  return matches.length ? [matches[0][1], matches[0][2]] : null;
}

/**
 * Read the canonical tag from a version-two draft marker, including earlier tag-only markers.
 * @param body - GitHub release notes containing optional metadata.
 * @returns Tag string, or undefined when no version-two marker is present.
 * @throws Error when markers are duplicated or the tag field is missing or duplicated.
 */
export function readDraftTag(body: string): string | undefined {
  const marker = readVersionedMarker(body);
  if (marker?.[0] !== "v2") return;
  const fields = marker[1]
    .trim()
    .split("\n")
    .filter((line) => line.startsWith("tag="));
  if (fields.length !== 1) throw new Error("Invalid release identity metadata");
  return fields[0].slice(4);
}

/**
 * Parse persistent release identity metadata, including legacy markers.
 * @param body - GitHub release notes; defaults to an empty string.
 * @returns Parsed marker, or null when none exists.
 * @throws Error for duplicate markers, unsupported versions, or malformed fields.
 */
export function parseReleaseMarker(body: string = ""): ParsedMarker | null {
  const marker = readVersionedMarker(body);
  if (marker) {
    const [version, content] = marker;
    const parser = parsers[version];
    if (!parser)
      throw new Error(
        "Unsupported release identity marker version: " + version,
      );
    return parser(content);
  }
  return parseLegacy(body);
}
/**
 * Check release metadata against the expected canonical identity.
 * @param body - Existing release notes.
 * @param expected - Known package, version, tag, and target fields to compare.
 * @returns Parsed marker, or a format-none result when metadata is absent.
 * @throws Error for mismatched identity or malformed metadata.
 */
export function validateReleaseMarker(
  body: string,
  expected: Partial<ReleaseMarkerIdentity>,
): ReleaseMarker {
  const marker = parseReleaseMarker(body);
  if (!marker) return { format: "none" };
  if (marker.format === "v2") {
    for (const key of ["package", "version", "tag", "target"]) {
      const field = key as keyof ReleaseMarkerIdentity;
      if (expected[field] && marker[field] !== expected[field])
        throw new Error(
          `Release identity mismatch for ${key}: marker=${marker[field]} expected=${expected[field]}`,
        );
    }
  } else if (
    expected.target &&
    marker.target &&
    marker.target !== expected.target &&
    marker.target !== expected.package
  ) {
    throw new Error("Legacy release target mismatch: " + marker.target);
  }
  return marker;
}
/**
 * Replace existing identity markers with a canonical version-two marker while preserving release notes.
 * @param body - Existing Markdown release notes.
 * @param expected - Canonical release identity and optional seed metadata.
 * @returns Updated Markdown with a single canonical marker.
 * @throws Error for conflicting metadata or missing required identity fields.
 */
export function writeReleaseMarker(
  body: string,
  expected: ReleaseMarkerIdentity,
): string {
  const previous = validateReleaseMarker(body, expected);
  const data: Record<string, string | undefined> = {
    package: expected.package,
    version: expected.version,
    tag: expected.tag,
    target: expected.target,
    "seed-sha":
      ("seed-sha" in previous ? previous["seed-sha"] : undefined) ||
      expected["seed-sha"],
    source:
      expected.source ||
      ("source" in previous ? previous.source : undefined) ||
      "existing",
  };
  for (const key of fields.slice(0, 4))
    if (!data[key])
      throw new Error("Missing expected release identity: " + key);
  const marker =
    "<!-- release-draft-sync:v2\n" +
    fields
      .filter((k) => data[k])
      .map((k) => k + "=" + data[k])
      .join("\n") +
    "\n-->";
  const clean = body
    .replace(versionedMarker, "")
    .replace(/<!--\s*release-draft-sync:target=[^>]*-->\s*/g, "")
    .replace(/<!--\s*release-draft-sync:seed-sha=[^>]*-->\s*/g, "")
    .trim();
  return marker + "\n\n" + clean;
}
