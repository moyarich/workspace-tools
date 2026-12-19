import { assertMutableRelease } from "../release-finalize/immutable-release-policy.js";
import {
  selectCanonicalRelease,
  type ReleaseCandidate,
} from "../release-finalize/find-canonical-release.js";
import {
  writeReleaseMarker,
  type ReleaseMarkerIdentity,
} from "../release-identity/release-marker.js";
import { readPublication } from "../release-publication/publication.js";

export interface NativeDraftCandidate extends ReleaseCandidate {
  prerelease?: boolean;
}

export interface NativeDraftWriteOptions {
  identity: ReleaseMarkerIdentity;
  name: string;
  existingId: string;
  readExistingBody: () => string;
  readBody: () => string;
}

/** Reconcile the exact draft identity and prepare native rendering without mutating releases. */
export function prepareNativeDraftWrite(
  releases: (NativeDraftCandidate | NativeDraftCandidate[])[],
  options: NativeDraftWriteOptions,
) {
  const { identity, name, existingId, readExistingBody, readBody } = options;
  const tag = identity.tag;
  if (!tag || !identity.version || !name)
    throw Error("Missing release identity");
  const selection = selectCanonicalRelease(releases, tag);
  if (selection.action === "skipped")
    return { eligible: false as const, reason: "already published" };
  const existing = selection.release;
  if (existing && readPublication(existing.body)?.tag === tag)
    return { eligible: false as const, reason: "already staged" };
  if (String(existing?.id ?? "") !== existingId)
    throw Error("Draft identity changed during reconciliation; rerun");
  if (
    existing &&
    (existing.body ?? "").trimEnd() !== readExistingBody().trimEnd()
  )
    throw Error("Draft notes changed during reconciliation; rerun");
  if (existing) assertMutableRelease(existing);
  const body = writeReleaseMarker(readBody(), identity);
  const reserved =
    /\$(?:RESOLVED_(?:VERSION(?:_MAJOR|_MINOR|_PATCH|_PRERELEASE)?|TAG)|NEXT_(?:MAJOR|MINOR|PATCH|PRERELEASE)_VERSION(?:_MAJOR|_MINOR|_PATCH|_PRERELEASE)?)(?![A-Z_])/;
  if (reserved.test(body))
    throw Error(
      "Curated notes contain a literal Release Drafter version token",
    );
  let nonce = "MOYA_LITERAL_DOLLAR";
  while (body.includes(nonce)) nonce += "_";
  const config = {
    "tag-prefix": tag,
    "tag-template": tag,
    "name-template": name,
    template: body.replace(/\$(?=[A-Z_])/g, nonce),
    replacers: [{ search: nonce, replace: "$$" }],
    prerelease: existing?.prerelease ?? false,
    latest: false,
  };
  return { eligible: true as const, body, config };
}
