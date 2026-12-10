import {
  findCanonicalRelease,
  type ReleaseCandidate,
} from "./find-canonical-release.js";

/** Resolve an exact recovery tag without choosing ambiguous or temporary release tags for deletion. */
export function selectRecoveryRelease<T extends ReleaseCandidate>(
  releases: (T | T[])[],
  tags: readonly string[],
  tag: string,
  matchMode: "exact" | "package-json",
): { matchedTag: string; release: T | null } {
  if (!tag || !["exact", "package-json"].includes(matchMode))
    throw new Error("Invalid recovery release selection");
  const records = releases.flat() as T[];
  if (records.filter((record) => record.tag_name === tag).length > 1)
    throw new Error("Ambiguous recovery release identity: " + tag);
  const release = findCanonicalRelease(records, tag);
  if (release && release.tag_name !== tag)
    throw new Error(
      "Canonical draft has a temporary tag; recovery requires explicit reconciliation: " +
        tag,
    );
  const matchedTag = release || tags.includes(tag) ? tag : "";
  if (matchMode === "exact" && !matchedTag)
    throw new Error("Exact release tag not found: " + tag);
  return { matchedTag, release };
}
