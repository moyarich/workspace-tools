import {
  requireActionBoolean,
  requireActionEnvironment,
} from "../github-actions/environment.js";
import { githubRepositoryPath } from "../github-api/transport.js";
import { validateRecoveryPackageSelector } from "../release-identity/recovery-package.js";

export type RecoveryMatchMode = "exact" | "package-json";

export interface RecoveryInput {
  root: string;
  repository: string;
  selector: string;
  matchMode: RecoveryMatchMode;
  exactTag: string;
  customTagPrefix: string;
  dryRun: boolean;
}

export interface RecoveryActionInput {
  input: RecoveryInput;
  output: string;
  summary: string;
}

/** Validate the common reset and restore contract before repository queries. */
export function validateRecoveryInput(input: RecoveryInput): void {
  githubRepositoryPath(input.repository);
  validateRecoveryPackageSelector(input.selector);
  if (!input.root || /[\r\n\0]/.test(input.selector))
    throw Error("Invalid recovery repository or selector");
  if (input.matchMode !== "exact" && input.matchMode !== "package-json")
    throw Error("Invalid recovery match mode");
  if (typeof input.dryRun !== "boolean")
    throw Error("Invalid recovery dry-run flag");
  if (input.matchMode === "exact" && !input.exactTag)
    throw Error("exact-tag is required when match-mode is exact");
  if (
    [input.exactTag, input.customTagPrefix].some((value) =>
      /[\r\n\0]/.test(value),
    )
  )
    throw Error("Invalid recovery tag input");
}

/** Parse the shared GitHub Actions environment once for both recovery commands. */
export function readRecoveryActionInput(
  env: Record<string, string | undefined>,
  root: string,
): RecoveryActionInput {
  const output = requireActionEnvironment(env, "GITHUB_OUTPUT");
  const summary = requireActionEnvironment(env, "GITHUB_STEP_SUMMARY");
  if (
    !env.ACTION_REPOSITORY ||
    (env.GH_REPO && env.GH_REPO !== env.ACTION_REPOSITORY)
  )
    throw Error("Inconsistent recovery repository");
  const matchMode = env.MATCH_MODE;
  if (matchMode !== "exact" && matchMode !== "package-json")
    throw Error("Invalid recovery match mode");
  const input: RecoveryInput = {
    root,
    repository: env.ACTION_REPOSITORY,
    selector: env.PACKAGE_SELECTOR ?? "",
    matchMode,
    exactTag: env.EXACT_TAG ?? "",
    customTagPrefix: env.CUSTOM_TAG_PREFIX ?? "",
    dryRun: requireActionBoolean(env.ACTION_DRY_RUN, "dry-run"),
  };
  validateRecoveryInput(input);
  return { input, output, summary };
}
