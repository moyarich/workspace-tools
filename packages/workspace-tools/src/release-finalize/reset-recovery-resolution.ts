import {
  createRecoveryDependencies,
  resolveRecoveryPackageIdentity,
  type RecoveryDependencies,
} from "./recovery-dependencies.js";
import { validateRecoveryInput, type RecoveryInput } from "./recovery-input.js";
import { createGitCommand } from "../git/command.js";
import { resolveGitCommit } from "../git/reference.js";
import {
  evaluateRecoveryRegistryEligibility,
  type RecoveryRegistryState,
} from "../release-publication/recovery-registry-state.js";
import {
  lookupGitHubTagRef,
  requireKnownGitHubTagRef,
  type GitHubTagRef,
} from "./github-tag-ref.js";
import { selectRecoveryRelease } from "./recovery-release-selection.js";
import { prepareRecoveryReleaseBackup } from "./recovery-release-backup.js";
import type { ResetRecoveryResolution } from "./recovery-outputs.js";

export type ResetRecoveryInput = RecoveryInput;

export interface ResetRecoveryDependencies extends RecoveryDependencies {
  ref: (repository: string, tag: string) => GitHubTagRef;
  git: (args: string[]) => string;
}

export type ResetRecoveryOutcome =
  | { state: "blocked"; registry: RecoveryRegistryState }
  | {
      state: "resolved";
      registry: RecoveryRegistryState;
      result: ResetRecoveryResolution;
    };

/** Bind reset resolution to the checked-out repository and shared package APIs. */
export function createResetRecoveryDependencies(
  root: string,
): ResetRecoveryDependencies {
  return {
    ...createRecoveryDependencies(root),
    ref: lookupGitHubTagRef,
    git: createGitCommand(root),
  };
}

/** Resolve a reset without mutating release, tag or registry state. */
export function resolveResetRecovery(
  input: ResetRecoveryInput,
  dependencies: ResetRecoveryDependencies = createResetRecoveryDependencies(
    input.root,
  ),
): ResetRecoveryOutcome {
  validateRecoveryInput(input);
  const { package: pkg, identity } = resolveRecoveryPackageIdentity(
    input,
    dependencies.package,
  );
  const registry = dependencies.registry(pkg);
  const eligibility = evaluateRecoveryRegistryEligibility(registry);
  if (!eligibility.verified)
    throw Error(
      "Unable to establish registry state for " + pkg.name + "@" + pkg.version,
    );
  if (!eligibility.resetAllowed) return { state: "blocked", registry };
  const commit = resolveGitCommit(dependencies.git, "HEAD");
  const ref = requireKnownGitHubTagRef(
    dependencies.ref(input.repository, identity.tag),
  );
  const previousTagCommit =
    ref.state === "present" ? resolveGitCommit(dependencies.git, ref.sha) : "";
  const { release } = selectRecoveryRelease(
    dependencies.releases(input.repository),
    [],
    identity.tag,
    "package-json",
  );
  const backup = prepareRecoveryReleaseBackup(
    release,
    identity.tag,
    "reset",
    input.dryRun,
    false,
  );
  if (backup.disposition !== "eligible")
    throw Error(identity.tag + " is immutable; Reset cannot modify it");
  return {
    state: "resolved",
    registry,
    result: {
      package: pkg,
      identity,
      backup,
      matchMode: input.matchMode,
      commit,
      previousTagCommit,
    },
  };
}
