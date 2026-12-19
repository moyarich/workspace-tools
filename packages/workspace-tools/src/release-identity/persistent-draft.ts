import semver from "semver";
import { readDraftTag } from "./release-marker.ts";
import { readPublication } from "../release-publication/publication.ts";
import { matchesCanonicalTag } from "../release-finalize/find-canonical-release.ts";

interface DraftRecord {
  id: number;
  tag_name: string;
  draft: boolean;
  body?: string | null;
  target_commitish?: string;
}

interface PersistentDraftOptions {
  prefix: string;
  branch: string;
  manifest: string;
  bump?: string;
  verifyBaseline: (tag: string, commit: string) => void;
}

/** Select an automatic draft or staged baseline without writing release state. */
export function selectPersistentDraft(
  releases: DraftRecord[],
  {
    prefix,
    branch,
    manifest,
    bump = "patch",
    verifyBaseline,
  }: PersistentDraftOptions,
): { version?: string; baselineTag?: string; baselineSha?: string } {
  const scoped = releases.flatMap((release) => {
    const info = release.draft ? readPublication(release.body) : null;
    const marker = release.draft ? readDraftTag(release.body ?? "") : undefined;
    const claims = new Set([release.tag_name, info?.tag, marker]);
    for (const claim of claims) {
      if (!claim?.startsWith(prefix)) continue;
      const claimedVersion = claim.slice(prefix.length);
      if (/^\d+\.\d+\.\d+/.test(claimedVersion) && semver.valid(claimedVersion))
        matchesCanonicalTag(release, claim);
    }
    const tag = info?.tag || marker || release.tag_name;
    if (!tag.startsWith(prefix)) return [];
    const version = tag.slice(prefix.length);
    if (!/^\d+\.\d+\.\d+/.test(version) || !semver.valid(version)) return [];
    if (
      info &&
      (info.schemaVersion !== 1 ||
        info.tag !== tag ||
        info.version !== version ||
        !/^[a-f0-9]{40}$/.test(info.commit))
    )
      throw Error("Invalid publication metadata: " + release.tag_name);
    return [{ release, info, tag, version }];
  });
  const completed = scoped
    .filter(({ release, info }) => !release.draft || info)
    .sort(
      (a, b) =>
        semver.rcompare(a.version, b.version) ||
        Number(a.release.draft) - Number(b.release.draft),
    );
  const baseline = completed[0];
  if (
    baseline?.info &&
    completed.filter(({ version }) => semver.eq(version, baseline.version))
      .length > 1
  )
    throw Error("Ambiguous staged baseline: " + baseline.tag);
  const candidates = scoped.filter(
    ({ release, info, version }) =>
      release.draft &&
      !info &&
      (!baseline || semver.gt(version, baseline.version)),
  );
  const result: {
    version?: string;
    baselineTag?: string;
    baselineSha?: string;
  } = {};
  if (baseline?.info) {
    verifyBaseline(baseline.tag, baseline.info.commit);
    result.baselineTag = baseline.tag;
    result.baselineSha = baseline.info.commit;
  }
  const exact = candidates.filter(({ version }) => version === manifest);
  if (exact.length > 1 || (!exact.length && candidates.length > 1))
    throw Error(
      "Multiple unpublished drafts for " +
        prefix +
        "; reconcile them before automatic drafting",
    );
  const selected = exact[0] || candidates[0];
  if (selected) {
    if (selected.release.target_commitish !== branch)
      throw Error(
        "Existing draft targets another branch: " + selected.release.tag_name,
      );
    result.version = selected.version;
  } else if (baseline?.info) {
    if (!/^\d+\.\d+\.\d+$/.test(baseline.version))
      throw Error("Staged prerelease requires explicit next version");
    if (bump !== "major" && bump !== "minor" && bump !== "patch")
      throw Error("Unsupported automatic staged baseline bump: " + bump);
    const next = semver.inc(baseline.version, bump);
    if (!next) throw Error("Invalid staged baseline version");
    result.version =
      /^\d+\.\d+\.\d+/.test(manifest) &&
      semver.valid(manifest) &&
      semver.gt(manifest, next)
        ? manifest
        : next;
  }
  return result;
}
