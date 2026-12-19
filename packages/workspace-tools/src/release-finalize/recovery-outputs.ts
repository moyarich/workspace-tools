import type { resolveRecoveryPackage } from "../release-identity/recovery-package.js";
import type { resolveRecoveryIdentity } from "../release-identity/recovery-identity.js";
import type { RestoreSourceResolution } from "../release-identity/restore-source.js";
import type { RecoveryReleaseBackup } from "./recovery-release-backup.js";
import type { RestoreRecoveryReport } from "./recovery-report.js";

export interface RecoveryResolution {
  package: ReturnType<typeof resolveRecoveryPackage>;
  identity: ReturnType<typeof resolveRecoveryIdentity>;
  backup: RecoveryReleaseBackup;
}

export interface ResetRecoveryResolution extends RecoveryResolution {
  matchMode: "exact" | "package-json";
  commit: string;
  previousTagCommit: string;
}

export interface RestoreRecoveryResolution
  extends
    RecoveryResolution,
    Omit<RestoreRecoveryReport, keyof RecoveryResolution | "source"> {
  source: RestoreSourceResolution;
}

/** Map shared recovery metadata to the declared action output contract. */
export function recoveryResolutionOutputs(
  result: RecoveryResolution,
): Record<string, string> {
  const { package: pkg, identity, backup } = result;
  if (backup.disposition !== "eligible" && backup.disposition !== "audit-only")
    throw Error("Blocked recovery cannot emit resolution outputs");
  return {
    name: pkg.name,
    "package-version": pkg.version,
    directory: pkg.directory,
    tag: identity.tag,
    "release-name": identity.releaseName,
    changelog: pkg.changelogPath,
    "tag-prefix": identity.tagPrefix,
    "backup-release-id": backup.releaseId,
    "backup-body-base64": backup.bodyBase64,
    "backup-updated-at": backup.updatedAt,
  };
}

/** Construct reset outputs without duplicating release backup mappings. */
export function resetRecoveryOutputs(
  result: ResetRecoveryResolution,
): Record<string, string> {
  if (result.backup.disposition !== "eligible")
    throw Error("Reset requires an eligible release");
  if (result.matchMode !== "exact" && result.matchMode !== "package-json")
    throw Error("Invalid recovery match mode");
  return {
    ...recoveryResolutionOutputs(result),
    "release-query":
      result.matchMode === "exact"
        ? result.identity.tag
        : result.package.version,
    "reset-commit": result.commit,
    "previous-tag-commit": result.previousTagCommit,
  };
}

/** Construct restore outputs from the same resolution used for its report. */
export function restoreRecoveryOutputs(
  result: RestoreRecoveryResolution,
): Record<string, string> {
  return {
    ...recoveryResolutionOutputs(result),
    "release-query": result.identity.tag,
    "matched-release-tag": result.matchedTag,
    "release-commit": result.source.commit,
    "restore-source": result.source.source,
    "restore-source-kind": result.source.kind,
    "resolved-source-kind": result.source.resolvedKind,
    "audit-finalized": String(result.backup.disposition === "audit-only"),
    "draft-seed-sha": result.backup.seedSha,
    "suggested-seed-sha": result.source.commit,
    "configured-registry": result.package.registry,
    "npm-registry-state": result.registry.npm,
    "github-registry-state": result.registry.github,
    "artifact-equivalence": result.status,
    "matched-registry": result.matchedRegistry,
    "equivalence-results": JSON.stringify(result.attempts),
  };
}
