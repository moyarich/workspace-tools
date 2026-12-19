import { resolveRecoveryPackage } from "../release-identity/recovery-package.js";
import { resolveRecoveryIdentity } from "../release-identity/recovery-identity.js";
import {
  createRecoveryRegistryInspector,
  type RecoveryRegistryState,
} from "../release-publication/recovery-registry-state.js";
import { listGitHubReleases } from "./github-releases.js";
import type { RecoveryInput } from "./recovery-input.js";

/** Read-only capabilities shared by reset and historical restore resolution. */
export interface RecoveryDependencies {
  package: typeof resolveRecoveryPackage;
  registry: (identity: {
    name: string;
    version: string;
  }) => RecoveryRegistryState;
  releases: typeof listGitHubReleases;
}

/** Bind common recovery capabilities without adding operation-specific policy. */
export function createRecoveryDependencies(root: string): RecoveryDependencies {
  return {
    package: resolveRecoveryPackage,
    registry: createRecoveryRegistryInspector(root),
    releases: listGitHubReleases,
  };
}

/** Resolve the selected manifest and its canonical or explicitly matched identity. */
export function resolveRecoveryPackageIdentity(
  input: RecoveryInput,
  resolvePackage: typeof resolveRecoveryPackage = resolveRecoveryPackage,
  commit?: string,
) {
  const pkg = resolvePackage(input.root, input.selector, commit);
  const identity = resolveRecoveryIdentity({
    packageName: pkg.name,
    packageDirectory: pkg.directory,
    version: pkg.version,
    customTagPrefix: input.customTagPrefix,
    matchMode: input.matchMode,
    exactTag: input.exactTag,
  });
  return { package: pkg, identity };
}
