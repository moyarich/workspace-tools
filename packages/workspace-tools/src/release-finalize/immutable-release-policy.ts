export type ReleaseMutationDisposition = "eligible" | "audit-only" | "blocked";

export interface ImmutableReleaseState {
  immutable?: boolean;
}

/** Evaluate release immutability independently of draft or publication state. */
export function releaseMutationDisposition(
  release: ImmutableReleaseState | null,
  allowAuditOnly = false,
): ReleaseMutationDisposition {
  if (
    release?.immutable !== undefined &&
    typeof release.immutable !== "boolean"
  )
    throw Error("Invalid release immutability state");
  if (!release?.immutable) return "eligible";
  return allowAuditOnly ? "audit-only" : "blocked";
}

/** Reject mutation of an immutable release, including a stale draft record. */
export function assertMutableRelease(release: ImmutableReleaseState): void {
  if (releaseMutationDisposition(release) !== "eligible")
    throw Error("Release is immutable");
}
