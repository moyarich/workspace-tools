import { isFullGitSha } from "../git/reference.js";
import {
  createRecoveryDependencies,
  resolveRecoveryPackageIdentity,
  type RecoveryDependencies,
} from "./recovery-dependencies.js";
import { validateRecoveryInput, type RecoveryInput } from "./recovery-input.js";
import { resolveRestoreSource } from "../release-identity/restore-source.js";
import {
  verifyRestoreArtifactEquivalenceAny,
  type RestoreEquivalenceAttempt,
} from "../release-identity/restore-equivalence.js";
import { evaluateRecoveryRegistryEligibility } from "../release-publication/recovery-registry-state.js";
import { listGitHubTags } from "./github-tags.js";
import { selectRecoveryRelease } from "./recovery-release-selection.js";
import { prepareRecoveryReleaseBackup } from "./recovery-release-backup.js";
import type { RestoreRecoveryResolution } from "./recovery-outputs.js";

export interface RestoreRecoveryInput extends RecoveryInput {
  source: string;
  skipFinalized: boolean;
}

export interface RestoreRecoveryDependencies extends RecoveryDependencies {
  source: typeof resolveRestoreSource;
  equivalence: typeof verifyRestoreArtifactEquivalenceAny;
  tags: typeof listGitHubTags;
}

export type RestoreRecoveryOutcome =
  | { state: "resolved"; result: RestoreRecoveryResolution }
  | { state: "mismatch"; attempts: RestoreEquivalenceAttempt[] };

/** Bind resolution to the existing package APIs and registry credentials. */
export function createRestoreRecoveryDependencies(
  root: string,
): RestoreRecoveryDependencies {
  return {
    source: resolveRestoreSource,
    ...createRecoveryDependencies(root),
    equivalence: verifyRestoreArtifactEquivalenceAny,
    tags: listGitHubTags,
  };
}

/** Resolve a historical restore without mutating GitHub release or tag state. */
export function resolveRestoreRecovery(
  input: RestoreRecoveryInput,
  dependencies: RestoreRecoveryDependencies = createRestoreRecoveryDependencies(
    input.root,
  ),
): RestoreRecoveryOutcome {
  validateRecoveryInput(input);
  if (!input.source || typeof input.skipFinalized !== "boolean")
    throw Error("Invalid restore source or skip-finalized flag");
  const source = dependencies.source(input.source, input.repository);
  if (!isFullGitSha(source.commit)) throw Error("Invalid restore commit");
  const { package: pkg, identity } = resolveRecoveryPackageIdentity(
    input,
    dependencies.package,
    source.commit,
  );
  const registry = dependencies.registry(pkg);
  const eligibility = evaluateRecoveryRegistryEligibility(registry);
  if (!eligibility.restoreAllowed)
    throw Error(
      "Unable to verify both registry states; Restore cannot proceed",
    );
  const registries = [
    ...(registry.npm === "published" ? ["https://registry.npmjs.org"] : []),
    ...(registry.github === "published" ? ["https://npm.pkg.github.com"] : []),
  ];
  const equivalence = registries.length
    ? dependencies.equivalence(
        input.root,
        input.selector,
        source.commit,
        registries,
      )
    : { equivalent: true, matchedRegistry: null, attempts: [] };
  if (
    !equivalence.equivalent ||
    (registries.length > 0 &&
      !registries.includes(equivalence.matchedRegistry ?? ""))
  )
    return { state: "mismatch", attempts: equivalence.attempts };
  const selection = selectRecoveryRelease(
    dependencies.releases(input.repository),
    dependencies.tags(input.repository),
    identity.tag,
    input.matchMode,
  );
  const backup = prepareRecoveryReleaseBackup(
    selection.release,
    identity.tag,
    "restore",
    input.dryRun,
    input.skipFinalized,
  );
  if (backup.disposition === "blocked")
    throw Error(identity.tag + " is immutable; Restore cannot modify it");
  return {
    state: "resolved",
    result: {
      package: pkg,
      identity,
      source,
      backup,
      registry,
      matchedTag: selection.matchedTag,
      status: registries.length ? "matched" : "not-required",
      matchedRegistry: equivalence.matchedRegistry ?? "",
      attempts: equivalence.attempts,
    },
  };
}
