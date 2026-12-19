import { executeRegistryCommand } from "./registry-transport.js";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Query a specific package version from an npm-compatible registry using an isolated temporary npm configuration.
 * @param identity - Package name and exact version.
 * @param registry - Registry URL and optional authentication token.
 * @param field - Exact version, distribution metadata, or package version inventory to query.
 * @returns True for a successful version query, parsed distribution metadata for dist, or null for a not-found response.
 * @throws Error for other npm failures or invalid distribution JSON.
 * @remarks Requires npm on PATH. Authentication is supplied through the subprocess environment.
 */
export function queryNpmField(
  identity: { name: string; version: string },
  registry: { url: string; token?: string },
  field: "version" | "dist" | "versions",
): unknown {
  const directory = mkdtempSync(join(tmpdir(), "workspace-publish-registry-"));
  const npmrc = join(directory, "npmrc");
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NPM_CONFIG_USERCONFIG: npmrc,
    npm_config_userconfig: npmrc,
  };
  if (registry.token) env.NODE_AUTH_TOKEN = registry.token;
  else delete env.NODE_AUTH_TOKEN;
  const url = new URL(registry.url);
  const scope = identity.name.startsWith("@")
    ? identity.name.split("/")[0]
    : "";
  const config = ["registry=" + registry.url];
  if (scope) config.push(scope + ":registry=" + registry.url);
  if (registry.token)
    config.push(
      "//" +
        url.host +
        url.pathname.replace(/\/$/, "") +
        "/:_authToken=${NODE_AUTH_TOKEN}",
    );
  try {
    writeFileSync(npmrc, config.join("\n") + "\n", { mode: 0o600 });
    const args = [
      "view",
      field === "versions"
        ? identity.name
        : identity.name + "@" + identity.version,
      field,
      "--registry",
      registry.url,
      "--json",
    ];
    args.push("--prefer-online", "--fetch-retries=1", "--fetch-timeout=20000");
    const output = executeRegistryCommand("npm", args, {
      cwd: directory,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const response = JSON.parse(output.toString());
    if (field === "version") {
      if (
        response === identity.version ||
        (Array.isArray(response) &&
          response.length === 1 &&
          response[0] === identity.version)
      )
        return true;
      throw new Error("Unexpected exact version response");
    }
    return Array.isArray(response) && !response.length ? null : response;
  } catch (error) {
    const failure = error as Error & {
      stdout?: Buffer | string;
      stderr?: Buffer | string;
    };
    if (
      /E404|404 Not Found|is not in this registry/i.test(
        [failure.stdout, failure.stderr, failure.message].join("\n"),
      )
    )
      return null;
    throw error;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
