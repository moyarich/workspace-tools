import { selectRelease } from "../release-publication/release-selection.js";
import { readDraftTag } from "../release-identity/release-marker.js";
import { readPublication } from "../release-publication/publication.js";

/** Minimal GitHub release record used for canonical identity selection. */
export interface ReleaseCandidate {
  /** GitHub's numeric release ID. */
  id: number;
  /** Actual GitHub tag, which may be temporary for drafts. */
  tag_name: string;
  /** Whether the release is unpublished. */
  draft: boolean;
  /** Whether GitHub protects this release from mutation. */
  immutable?: boolean;
  /** Release notes, optionally containing canonical identity metadata. */
  body?: string | null;
}

/**
 * Match the exact tag or a draft's canonical identity metadata.
 * Published releases are matched only by their actual tag.
 *
 * @param release - Release record to inspect.
 * @param tag - Expected canonical release tag.
 * @returns Whether the record claims the requested tag.
 * @throws Error for conflicting identity metadata.
 */
export function matchesCanonicalTag(
  release: ReleaseCandidate,
  tag: string,
): boolean {
  if (!release.draft) return release.tag_name === tag;
  const body = release.body ?? "";
  const tags = [readPublication(body)?.tag, readDraftTag(body)].filter(Boolean);
  if (
    (release.tag_name === tag || tags.includes(tag)) &&
    tags.some((value) => value !== tag)
  )
    throw Error("Conflicting release identity metadata: " + release.id);
  return release.tag_name === tag || tags.includes(tag);
}

/**
 * Select the canonical release from records or paginated GitHub responses.
 *
 * @typeParam T - Release record type, including any additional caller fields.
 * @param releases - Release records or arrays of release records.
 * @param tag - Expected canonical tag.
 * @returns Selection details, including the matching release or no match.
 * @throws Error when identity metadata conflicts or selection is ambiguous.
 */
export function selectCanonicalRelease<T extends ReleaseCandidate>(
  releases: (T | T[])[],
  tag: string,
) {
  return selectRelease<T>(releases.flat() as T[], tag, matchesCanonicalTag);
}

/**
 * Find the canonical release for a tag, preferring an existing published release.
 *
 * @typeParam T - Release record type.
 * @param releases - Flat or paginated GitHub release records.
 * @param tag - Expected canonical tag.
 * @returns The original matching record, or null if no release matches.
 * @throws Error when identity metadata conflicts or selection is ambiguous.
 * @example
 * findCanonicalRelease([{ id: 1, tag_name: "v1.0.0", draft: false }], "v1.0.0");
 */
export function findCanonicalRelease<T extends ReleaseCandidate>(
  releases: (T | T[])[],
  tag: string,
): T | null {
  return selectCanonicalRelease<T>(releases, tag).release;
}
