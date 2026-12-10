import type {
  Publication,
  PublicationTarget,
  RegistryResult,
} from "./publication.ts";
import { queryNpmField } from "./npm-registry.ts";
import { verifyExtensionPublication } from "./verify-extension-publication.ts";

export async function queryPublication(
  info: Publication,
  target: PublicationTarget,
  env: NodeJS.ProcessEnv = process.env,
): Promise<RegistryResult> {
  if ((info.artifactType ?? "npm") !== "npm")
    return verifyExtensionPublication(info, target, { env });
  if (
    target.tokenSource === "custom-registry-token" &&
    env.CUSTOM_REGISTRY_TOKEN
  )
    throw Error(
      "Custom registry credentials require a trusted registry allowlist",
    );
  const token =
    target.tokenSource === "npm-token"
      ? env.NPM_TOKEN
      : target.tokenSource === "github-token"
        ? env.GH_TOKEN
        : undefined;
  try {
    const dist = queryNpmField(
      { name: info.package, version: info.version },
      { url: target.url, token },
      "dist",
    );
    // Registry responses describe package bytes, never pre-authorize publication.
    if (dist === null || dist === undefined) return false;
    if (typeof dist === "object") return dist as RegistryResult;
    throw Error("Invalid registry response");
  } catch {
    throw Error("Registry query failed: " + target.alias);
  }
}
