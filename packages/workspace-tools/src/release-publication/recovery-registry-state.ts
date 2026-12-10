import { verifyGitHubPackageAbsence } from "./github-package-absence.js";
import semver from "semver";
import { queryNpmField } from "./npm-registry.js";

export type RecoveryRegistryStatus = "published" | "missing" | "unknown";
export interface RecoveryRegistryState {
  npm: RecoveryRegistryStatus;
  github: RecoveryRegistryStatus;
  publishedRegistries: string[];
}

/** Inspect exact-version publication independently at both supported recovery registries. */
export function inspectRecoveryRegistryState(
  identity: { name: string; version: string },
  githubToken?: string,
  query: typeof queryNpmField = queryNpmField,
  verifyPackageAbsence: (name: string) => boolean = () => false,
): RecoveryRegistryState {
  if (
    !/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(identity.name) ||
    !semver.valid(identity.version)
  )
    throw new Error("Expected an exact package identity for recovery");
  const publishedRegistries: string[] = [];
  function inspect(url: string, token?: string): RecoveryRegistryStatus {
    try {
      const response = query(identity, { url, token }, "version");
      if (response === true) {
        publishedRegistries.push(url);
        return "published";
      }
      if (response !== null) return "unknown";
      // Private GitHub Packages can conceal authorization failures behind 404.
      if (url === "https://npm.pkg.github.com") {
        const inventory = query(identity, { url, token }, "versions");
        const versions =
          typeof inventory === "string" ? [inventory] : inventory;
        if (
          !Array.isArray(versions) ||
          !versions.length ||
          versions.some(
            (version) => typeof version !== "string" || !semver.valid(version),
          )
        )
          return inventory === null && verifyPackageAbsence(identity.name)
            ? "missing"
            : "unknown";
        return versions.includes(identity.version) ? "unknown" : "missing";
      }
      return "missing";
    } catch {
      return "unknown";
    }
  }
  return {
    npm: inspect("https://registry.npmjs.org"),
    github: inspect("https://npm.pkg.github.com", githubToken),
    publishedRegistries,
  };
}

/** Decide registry-based recovery eligibility without performing a mutation. */
export function evaluateRecoveryRegistryEligibility(
  state: RecoveryRegistryState,
): {
  verified: boolean;
  resetAllowed: boolean;
  restoreAllowed: boolean;
  requiresArtifactEquivalence: boolean;
} {
  const verified = [state.npm, state.github].every(
    (status) => status === "published" || status === "missing",
  );
  const published = state.npm === "published" || state.github === "published";
  return {
    verified,
    resetAllowed: verified && !published,
    restoreAllowed: verified,
    requiresArtifactEquivalence: published,
  };
}

/** Bind registry recovery checks to repository context and configured credentials. */
export function createRecoveryRegistryInspector(
  root: string,
  env: NodeJS.ProcessEnv = process.env,
): (identity: { name: string; version: string }) => RecoveryRegistryState {
  return (identity) =>
    inspectRecoveryRegistryState(identity, env.GH_TOKEN, undefined, (name) =>
      verifyGitHubPackageAbsence(root, name, env.GH_PACKAGE_OWNER_TOKEN),
    );
}
