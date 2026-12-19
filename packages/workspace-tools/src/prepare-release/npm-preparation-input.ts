import semver from "semver";
import { releaseVersionBumps } from "../release-identity/release-versions.js";

/** Validate npm preparation version selection before any branch mutation. */
export function validateNpmPreparationInput(
  mode: string,
  bump: string,
  exact: string,
): void {
  if (mode !== "bump" && mode !== "exact")
    throw Error("Prepare Release supports bump or exact version selection.");
  if (!releaseVersionBumps.some((value) => value === bump))
    throw Error("Invalid version bump: " + bump);
  if (mode === "exact" && !semver.valid(exact))
    throw Error(
      "A valid exact version is required when version selection is exact.",
    );
}
