import { writeFile } from "node:fs/promises";

export function vsixUrl(
  source: string,
  name: string,
  version: string,
  variant = "",
) {
  if (!/^[a-z0-9-]+\.[a-z0-9-]+$/i.test(name))
    throw Error("Invalid extension identity");
  if (!/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i.test(version))
    throw Error("Invalid version");
  if (variant && !/^[a-z0-9-]+$/.test(variant)) throw Error("Invalid platform");
  const [publisher, extension] = name.split(".");
  if (source === "openvsx") {
    return new URL(
      "https://open-vsx.org/api/" +
        publisher +
        "/" +
        extension +
        "/" +
        (variant ? variant + "/" : "") +
        version +
        "/file/" +
        publisher +
        "." +
        extension +
        "-" +
        version +
        (variant ? "@" + variant : "") +
        ".vsix",
    );
  }
  if (source === "marketplace") {
    const url = new URL(
      "https://marketplace.visualstudio.com/_apis/public/gallery/publishers/" +
        publisher +
        "/vsextensions/" +
        extension +
        "/" +
        version +
        "/vspackage",
    );
    if (variant) url.searchParams.set("targetPlatform", variant);
    return url;
  }
  throw Error("Unsupported VSIX registry");
}

export async function recoverVsix(
  source: string,
  name: string,
  version: string,
  variant: string,
  output: string,
  request = globalThis.fetch,
) {
  const response = await request(vsixUrl(source, name, version, variant), {
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok)
    throw Error("Registry archive unavailable: " + response.status);
  if (new URL(response.url).protocol !== "https:")
    throw Error("Insecure download redirect");
  await writeFile(output, Buffer.from(await response.arrayBuffer()));
}
