import {
  executeRegistryCommand,
  type RegistryCommand,
} from "./registry-transport.ts";
import {
  parseGitHubApiPages,
  githubApiPaginationArgs,
} from "../github-api/pagination.ts";
import { githubApiHttpStatus } from "../github-api/http-error.ts";

/** Verify a GitHub Packages miss with an owner-wide, authenticated inventory.
 * Repository-scoped tokens cannot prove owner-wide absence; require a
 * separately configured owner credential and a successful inventory response.
 */
export function verifyGitHubPackageAbsence(
  root: string,
  packageName: string,
  ownerToken: string | undefined,
  run: RegistryCommand = executeRegistryCommand,
): boolean {
  if (!ownerToken) return false;
  const match = /^@([a-z\d-]+)\/([a-z\d._-]+)$/i.exec(packageName);
  if (!match) return false;
  const [, owner, name] = match;
  const options = {
    cwd: root,
    env: { ...process.env, GH_TOKEN: ownerToken },
    encoding: "utf8" as const,
    stdio: ["ignore", "pipe", "pipe"] as ["ignore", "pipe", "pipe"],
  };
  const request = (args: string[]) => run("gh", args, options);
  try {
    const account = JSON.parse(request(["api", "user"]));
    if (account?.login?.toLowerCase() !== owner.toLowerCase()) {
      console.error(
        "GitHub package inventory credential does not belong to the package owner.",
      );
      return false;
    }
    const pages = parseGitHubApiPages(
      request(
        githubApiPaginationArgs("user/packages?package_type=npm&per_page=100"),
      ),
    );
    return pages.every((page) =>
      page.every((entry) => {
        const record = entry as { name?: unknown } | null;
        return (
          typeof record?.name === "string" &&
          ![name.toLowerCase(), packageName.toLowerCase()].includes(
            record.name.toLowerCase(),
          )
        );
      }),
    );
  } catch (error) {
    const status = githubApiHttpStatus(error);
    console.error(
      "GitHub package inventory verification failed" +
        (status ? " (HTTP " + status + ")" : "") +
        "; check the owner credential and read:packages permission.",
    );
    return false;
  }
}
