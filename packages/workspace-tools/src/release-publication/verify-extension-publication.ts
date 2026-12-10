import type { Publication, PublicationTarget } from "./publication.ts";

interface MarketplaceResult {
  extensions?: {
    publisher?: { publisherName: string };
    extensionName: string;
    versions?: { version: string; targetPlatform?: string }[];
  }[];
}

// Public store verification. A submission or review is not publication.
export async function verifyExtensionPublication(
  info: Publication,
  target: PublicationTarget,
  options: { fetch?: typeof globalThis.fetch; env?: NodeJS.ProcessEnv } = {},
) {
  const request = options.fetch ?? globalThis.fetch;
  const version = info.version;
  const enc = encodeURIComponent;
  async function json<T>(
    url: string,
    init: RequestInit = {},
  ): Promise<T | null> {
    const response = await request(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 404) return null;
    if (!response.ok)
      throw Error(
        "Store query failed: " + target.alias + " (" + response.status + ")",
      );
    return (await response.json()) as T;
  }
  const type = target.query?.type;
  if (type === "openvsx") {
    const [publisher, name, extra] = info.package.split(".");
    if (!publisher || !name || extra)
      throw Error("Invalid VS Code extension ID");
    const data = await json<{
      error?: unknown;
      namespace?: string;
      name?: string;
      version?: string;
    }>(
      "https://open-vsx.org/api/" +
        enc(publisher) +
        "/" +
        enc(name) +
        "/" +
        enc(version),
    );
    return Boolean(
      data &&
      !data.error &&
      data.namespace === publisher &&
      data.name === name &&
      data.version === version,
    );
  }
  if (type === "marketplace") {
    const data = await json<{ results?: MarketplaceResult[] }>(
      "https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json;api-version=7.1-preview.1",
        },
        body: JSON.stringify({
          filters: [
            {
              criteria: [{ filterType: 7, value: info.package }],
              pageNumber: 1,
              pageSize: 1,
            },
          ],
          flags: 1,
        }),
      },
    );
    return Boolean(
      data?.results?.some((result: MarketplaceResult) =>
        result.extensions?.some(
          (extension) =>
            (
              extension.publisher?.publisherName +
              "." +
              extension.extensionName
            ).toLowerCase() === info.package.toLowerCase() &&
            extension.versions?.some(
              (entry) =>
                entry.version === version &&
                (!info.variant || entry.targetPlatform === info.variant),
            ),
        ),
      ),
    );
  }
  if (type === "firefox") {
    const id = target.query?.addonId;
    if (!id || typeof id !== "string") throw Error("Missing Firefox add-on ID");
    const data = await json<{ version?: string; file?: { status?: string } }>(
      "https://addons.mozilla.org/api/v5/addons/addon/" +
        enc(id) +
        "/versions/" +
        enc(version) +
        "/",
    );
    return Boolean(data?.version === version && data.file?.status === "public");
  }
  if (type === "chrome") {
    const { publisherId, extensionId } = target.query ?? {};
    if (!publisherId || !extensionId || !/^[a-p]{32}$/.test(extensionId))
      throw Error("Invalid Chrome store identity");
    const env = options.env ?? process.env;
    if (
      !env.CHROME_CLIENT_ID ||
      !env.CHROME_CLIENT_SECRET ||
      !env.CHROME_REFRESH_TOKEN
    )
      throw Error("Missing Chrome status credentials");
    const token = await json<{ access_token?: string }>(
      "https://oauth2.googleapis.com/token",
      {
        method: "POST",
        body: new URLSearchParams({
          client_id: env.CHROME_CLIENT_ID,
          client_secret: env.CHROME_CLIENT_SECRET,
          refresh_token: env.CHROME_REFRESH_TOKEN,
          grant_type: "refresh_token",
        }),
      },
    );
    if (!token?.access_token)
      throw Error("Chrome OAuth response missing access token");
    const data = await json<{
      publishedItemRevisionStatus?: {
        distributionChannels?: {
          crxVersion: string;
          deployPercentage: number;
        }[];
      };
    }>(
      "https://chromewebstore.googleapis.com/v2/publishers/" +
        enc(publisherId) +
        "/items/" +
        enc(extensionId) +
        ":fetchStatus",
      {
        headers: { authorization: "Bearer " + token.access_token },
      },
    );
    return Boolean(
      data?.publishedItemRevisionStatus?.distributionChannels?.some(
        (channel: { crxVersion: string; deployPercentage: number }) =>
          channel.crxVersion === version && channel.deployPercentage > 0,
      ),
    );
  }
  throw Error("Unsupported extension publication query: " + type);
}
