interface ReleaseRecord {
  id: number;
  tag_name: string;
  draft: boolean;
}

/**
 * Discriminated release selection outcome: skip a published release, reuse a draft, or create a release.
 */
export type ReleaseSelection<T> =
  | { action: "skipped"; release: T; reason: "already published" }
  | { action: "reused"; release: T }
  | { action: "create"; release: null };

/**
 * Select the release record that owns a tag before writing release metadata.
 * @typeParam T - Release record type, including caller-specific fields.
 * @param releases - Candidate release records.
 * @param tag - Expected exact tag.
 * @param matchesDraft - Optional draft identity matcher, defaulting to exact tag equality.
 * @returns Published, reusable draft, or creation decision.
 * @throws Error when multiple drafts match and no published release owns the tag.
 */
export function selectRelease<T extends ReleaseRecord>(
  releases: readonly T[],
  tag: string,
  matchesDraft: (release: T, tag: string) => boolean = (release, tag) =>
    release.tag_name === tag,
): ReleaseSelection<T> {
  const published = releases.find(
    (release) => !release.draft && release.tag_name === tag,
  );
  if (published)
    return {
      action: "skipped",
      release: published,
      reason: "already published",
    };

  const drafts = releases.filter(
    (release) => release.draft && matchesDraft(release, tag),
  );
  if (drafts.length > 1) throw Error("Ambiguous release identity: " + tag);
  if (drafts.length === 1) return { action: "reused", release: drafts[0] };
  return { action: "create", release: null };
}
