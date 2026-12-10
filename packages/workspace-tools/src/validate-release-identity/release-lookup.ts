import {
  findCanonicalRelease,
  type ReleaseCandidate,
} from "../release-finalize/find-canonical-release.js";

/** Validate API records before delegating to the canonical release selector. */
export type ReleaseRecord = ReleaseCandidate;

export function findReleaseByTag(
  raw: string,
  tag: string,
): ReleaseRecord | undefined {
  const pages: unknown = JSON.parse(raw);
  if (!Array.isArray(pages))
    throw new Error("GitHub releases response must be an array");
  const releases = pages
    .flat()
    .filter(
      (value): value is ReleaseRecord =>
        value !== null &&
        typeof value === "object" &&
        Number.isSafeInteger(value.id) &&
        typeof value.tag_name === "string" &&
        typeof value.draft === "boolean" &&
        (value.body === undefined ||
          value.body === null ||
          typeof value.body === "string"),
    );
  return findCanonicalRelease(releases, tag) ?? undefined;
}
