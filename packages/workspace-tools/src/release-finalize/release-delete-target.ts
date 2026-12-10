import { listGitHubTags } from "./github-tags.js";
import type { ReleaseCandidate } from "./find-canonical-release.js";
import { listGitHubReleases } from "./github-releases.js";
import {
  lookupGitHubTagRef,
  requireKnownGitHubTagRef,
  type GitHubTagRef,
} from "./github-tag-ref.js";

/** Select exact matches before considering case-insensitive substring matches. */
export function selectReleaseDeleteTags(
  tags: readonly string[],
  query: string,
  exactOnly: boolean,
): string[] {
  if (!query.trim() || /[\r\n\0]/.test(query))
    throw Error("Invalid release tag search");
  const candidates = [...new Set(tags)].sort();
  if (candidates.includes(query)) return [query];
  if (exactOnly) return [];
  return candidates.filter((tag) =>
    tag.toLowerCase().includes(query.toLowerCase()),
  );
}

export interface ReleaseDeleteTargetDependencies {
  tags: (repository: string) => string[];
  releases: (repository: string) => ReleaseCandidate[];
  ref: (repository: string, tag: string) => GitHubTagRef;
}

export type ReleaseDeleteTarget =
  | { state: "absent" }
  | { state: "ambiguous"; matches: string[] }
  | {
      state: "resolved";
      tag: string;
      sha: string;
      release: ReleaseCandidate | null;
      assets: number;
    };

/** Resolve a deletion target without performing any mutation. */
export function resolveReleaseDeleteTarget(
  repository: string,
  query: string,
  exactOnly: boolean,
  dependencies: ReleaseDeleteTargetDependencies = {
    tags: listGitHubTags,
    releases: listGitHubReleases,
    ref: lookupGitHubTagRef,
  },
): ReleaseDeleteTarget {
  const releases = dependencies.releases(repository);
  const matches = selectReleaseDeleteTags(
    [
      ...dependencies.tags(repository),
      ...releases.map((release) => release.tag_name),
    ],
    query,
    exactOnly,
  );
  if (!matches.length) return { state: "absent" };
  if (matches.length > 1) return { state: "ambiguous", matches };
  const tag = matches[0]!;
  const ref = requireKnownGitHubTagRef(dependencies.ref(repository, tag));
  const records = dependencies
    .releases(repository)
    .filter((release) => release.tag_name === tag);
  if (records.length > 1) throw Error("Several release records share " + tag);
  const release = records[0] ?? null;
  const assets = (release as (ReleaseCandidate & { assets?: unknown }) | null)
    ?.assets;
  if (release && !Array.isArray(assets))
    throw Error("Invalid release asset inventory");
  return {
    state: "resolved",
    tag,
    sha: ref.state === "present" ? ref.sha : "",
    release,
    assets: Array.isArray(assets) ? assets.length : 0,
  };
}

/** Map resolved deletion metadata to action outputs. */
export function releaseDeleteTargetOutputs(
  target: Exclude<ReleaseDeleteTarget, { state: "ambiguous" }>,
): Record<string, string> {
  const resolved = target.state === "resolved" ? target : null;
  return {
    tag: resolved?.tag ?? "",
    "tag-exists": String(Boolean(resolved?.sha)),
    "release-exists": String(Boolean(resolved?.release)),
    "release-id": String(resolved?.release?.id ?? ""),
    "release-assets": String(resolved?.assets ?? 0),
    "release-draft": String(resolved?.release?.draft ?? false),
    sha: resolved?.sha ?? "",
    "match-count": resolved ? "1" : "0",
  };
}
