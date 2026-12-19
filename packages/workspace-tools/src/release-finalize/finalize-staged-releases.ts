import { assertMutableRelease } from "./immutable-release-policy.js";
import { selectCanonicalRelease } from "./find-canonical-release.ts";
import {
  artifactName,
  type ReleaseAsset,
} from "../release-publication/release-artifact.ts";
import {
  readPublication,
  writePublication,
  validatePublication,
  verifyRegistryDist,
  type Publication,
  type PublicationTarget,
  type ArchiveChecksums,
  type RegistryResult,
} from "../release-publication/publication.ts";
export { readPublication, writePublication, verifyRegistryDist };

export interface StagedGitHubRelease {
  id: number;
  tag_name: string;
  name?: string;
  body?: string | null;
  draft: boolean;
  immutable?: boolean;
  html_url: string;
  assets: ReleaseAsset[];
}

export type StagedReleaseQuery = (
  info: Publication,
  target: PublicationTarget,
  archive: null,
) => Promise<RegistryResult>;
type Report = (target: PublicationTarget, status: string) => void;
type Progress = (message: string) => void;
export interface StagedReleaseApi {
  commit: (tag: string) => string | Promise<string>;
  tagExists: (tag: string) => boolean | Promise<boolean>;
  archive: (
    asset: ReleaseAsset,
    info: Publication,
    companions?: ReleaseAsset[],
  ) => ArchiveChecksums | Promise<ArchiveChecksums>;
  release: (id: number) => StagedGitHubRelease | Promise<StagedGitHubRelease>;
  listReleases: () => StagedGitHubRelease[] | Promise<StagedGitHubRelease[]>;
  updateBody: (
    id: number,
    body: string,
  ) => StagedGitHubRelease | Promise<StagedGitHubRelease>;
  publish: (id: number, tag: string) => unknown;
}
type FinalizeAPI = Pick<
  StagedReleaseApi,
  "commit" | "tagExists" | "archive" | "release" | "publish" | "listReleases"
>;
type BackfillAPI = Pick<
  StagedReleaseApi,
  "commit" | "tagExists" | "archive" | "listReleases" | "updateBody"
>;

async function verifyReleasePublication(
  release: StagedGitHubRelease,
  info: Publication,
  api: Pick<StagedReleaseApi, "commit" | "tagExists" | "archive">,
  query: StagedReleaseQuery,
  report: Report,
  progress: Progress,
) {
  progress("Validate publication metadata");
  validatePublication(info, release);
  progress("Verify canonical Git tag " + info.tag + " at " + info.commit);
  const actualCommit = await api.commit(info.tag);
  progress(
    "Git tag commit: expected " + info.commit + "; resolved " + actualCommit,
  );
  if (actualCommit !== info.commit) throw Error("Canonical tag changed");
  const assetName = artifactName({
    type: info.artifactType ?? "npm",
    name: info.package,
    version: info.version,
    variant: info.variant,
  });
  const assets = release.assets.filter(
    (a) => a.name === assetName && a.state === "uploaded",
  );
  if (assets.length !== 1)
    throw Error("Expected exactly one canonical release archive");
  if (release.tag_name !== info.tag && (await api.tagExists(release.tag_name)))
    throw Error("Draft refers to a different existing Git tag");
  progress(
    "Canonical archive located: " +
      assetName +
      " (asset #" +
      assets[0].id +
      "; size " +
      (assets[0].size ?? "unknown") +
      " bytes; digest " +
      assets[0].digest +
      ")",
  );
  const results = await Promise.all(
    info.targets.map(async (target) => {
      report(
        target,
        "checking version availability (" +
          (target.required === false ? "optional" : "required") +
          ")",
      );
      try {
        progress(
          "StagedReleaseQuery " +
            target.alias +
            ": " +
            new URL(target.url).origin +
            " — " +
            info.package +
            "@" +
            info.version +
            " (" +
            (target.query?.type ?? "npm") +
            ")",
        );
        const result = await query(info, target, null);
        report(target, result ? "version available" : "version not available");
        return { target, result };
      } catch (error) {
        report(target, "blocked: " + stagedReleaseErrorMessage(error));
        return { target, error };
      }
    }),
  );
  const required = results.filter(({ target }) => target.required !== false);
  const blocked = required.find(({ error }) => error);
  if (blocked) throw blocked.error;
  if (required.some(({ result }) => !result)) {
    progress(
      "Required registry version missing: " +
        required
          .filter(({ result }) => !result)
          .map(({ target }) => target.alias)
          .join(", ") +
        "; keep draft and skip archive download",
    );
    return null;
  }
  progress("Download and verify canonical archive: " + assetName);
  const archive = await api.archive(assets[0], info);
  progress("Canonical archive digest and manifest verified");
  for (const row of results) {
    if (!row.result) continue;
    try {
      report(
        row.target,
        "verifying " +
          ((info.artifactType ?? "npm") === "npm"
            ? "archive checksum"
            : "published version"),
      );
      if ((info.artifactType ?? "npm") === "npm" && row.result !== true) {
        const dist =
          Array.isArray(row.result) && row.result.length === 1
            ? row.result[0]
            : row.result;
        const safeDigest = (value: unknown) =>
          typeof value === "string" &&
          /^(?:[a-f0-9]{40}|sha512-[A-Za-z0-9+/=]+)$/.test(value)
            ? value
            : "missing or unsupported";
        const checksum =
          typeof dist === "object" && dist && !Array.isArray(dist)
            ? dist
            : undefined;
        const field = checksum?.integrity ? "integrity" : "shasum";
        progress(
          row.target.alias +
            " " +
            field +
            ": expected " +
            safeDigest(
              field === "integrity" ? archive.integrity : archive.sha1,
            ) +
            "; registry returned " +
            safeDigest(checksum?.[field]),
        );
      }
      const verified =
        (info.artifactType ?? "npm") === "npm"
          ? verifyRegistryDist(row.result, archive, row.target.alias)
          : row.result === true;
      if (!verified)
        throw Error("Registry verification failed: " + row.target.alias);
      report(
        row.target,
        (info.artifactType ?? "npm") === "npm"
          ? "checksum verified"
          : "version verified",
      );
    } catch (error) {
      report(row.target, "blocked: " + stagedReleaseErrorMessage(error));
      if (row.target.required !== false) throw error;
    }
  }
  return assets[0];
}

export async function finalizeRelease(
  release: StagedGitHubRelease,
  api: FinalizeAPI,
  query: StagedReleaseQuery,
  dryRun: boolean,
  report: Report = () => {},
  progress: Progress = () => {},
) {
  const info = readPublication(release.body);
  if (!release.draft || !info) return "skipped";
  assertMutableRelease(release);
  const selected = selectCanonicalRelease(await api.listReleases(), info.tag);
  if (selected.action === "skipped")
    return "skipped — canonical release already published";
  if (selected.release?.id !== release.id)
    throw Error("Canonical draft identity changed");
  const asset = await verifyReleasePublication(
    release,
    info,
    api,
    query,
    report,
    progress,
  );
  if (!asset) return "awaiting registry publication";
  progress("Recheck release identity and canonical tag before publication");
  const current = await api.release(release.id);
  if (!current.draft) {
    if (current.id !== release.id || current.tag_name !== info.tag)
      throw Error("Published release identity changed");
    return "already published";
  }
  assertMutableRelease(current);
  if (
    current.id !== release.id ||
    current.tag_name !== release.tag_name ||
    current.name !== release.name ||
    JSON.stringify(readPublication(current.body)) !== JSON.stringify(info) ||
    !current.assets.some((a) => a.id === asset.id && a.digest === asset.digest)
  )
    throw Error("Release identity or archive changed");
  if ((await api.commit(info.tag)) !== info.commit)
    throw Error("Canonical tag changed");
  const latest = selectCanonicalRelease(await api.listReleases(), info.tag);
  if (latest.action === "skipped")
    return "skipped — canonical release already published";
  if (latest.release?.id !== release.id)
    throw Error("Canonical draft identity changed");
  if (dryRun) {
    progress("Dry run: all required checks passed; no release changes made");
    return "ready (preview)";
  }
  progress("Publish GitHub release #" + release.id + " using " + info.tag);
  await api.publish(release.id, info.tag);
  progress("GitHub publication confirmed");
  return "published";
}
export async function recordPendingPublication(
  release: StagedGitHubRelease,
  info: Publication,
  api: Pick<
    StagedReleaseApi,
    "commit" | "tagExists" | "archive" | "release" | "updateBody"
  >,
) {
  if (!release.draft) throw Error("Release is no longer a draft");
  assertMutableRelease(release);
  validatePublication(info, release);
  if ((await api.commit(info.tag)) !== info.commit)
    throw Error("Canonical tag changed");
  if (release.tag_name !== info.tag && (await api.tagExists(release.tag_name)))
    throw Error("Draft refers to a different existing Git tag");
  const name = artifactName({
    type: info.artifactType ?? "npm",
    name: info.package,
    version: info.version,
    variant: info.variant,
  });
  const assets = release.assets.filter(
    (asset) => asset.name === name && asset.state === "uploaded",
  );
  if (assets.length !== 1)
    throw Error("Expected exactly one canonical release archive");
  await api.archive(assets[0], info);
  const body = writePublication(release.body ?? "", info);
  if (body === release.body) return;
  const current = await api.release(release.id);
  assertMutableRelease(current);
  if (
    !current.draft ||
    current.body !== release.body ||
    current.tag_name !== release.tag_name ||
    assetIdentity(current.assets) !== assetIdentity(release.assets) ||
    (await api.commit(info.tag)) !== info.commit
  )
    throw Error(
      "Draft, canonical tag, or archive changed before recording publication",
    );
  await api.updateBody(release.id, body);
}

function assertUniqueDraft(
  release: StagedGitHubRelease,
  releases: StagedGitHubRelease[],
) {
  const selection = selectCanonicalRelease(releases, release.tag_name);
  if (selection.action === "skipped")
    throw Error(
      "Canonical tag already has a published GitHub release" +
        (release.assets.length ? "" : "; draft has no attached archives"),
    );
  if (selection.release?.id !== release.id)
    throw Error("Canonical draft identity changed");
}

function assetIdentity(assets: ReleaseAsset[]) {
  return JSON.stringify(
    assets.map(({ id, name, digest, size, state }) => [
      id,
      name,
      digest,
      size,
      state,
    ]),
  );
}

export async function backfillRelease({
  release,
  releases,
  packagePattern,
  targets,
  api,
  query,
  dryRun,
  report = () => {},
  progress = () => {},
}: {
  release: StagedGitHubRelease;
  releases: StagedGitHubRelease[];
  packagePattern: RegExp;
  targets: PublicationTarget[];
  api: BackfillAPI;
  query: StagedReleaseQuery;
  dryRun: boolean;
  report?: Report;
  progress?: Progress;
}) {
  if (!release.draft) return "skipped — already published";
  const tag = release.tag_name;
  const separator = tag.lastIndexOf("@");
  const name = tag.slice(0, separator);
  if (separator < 1 || !packagePattern.test(name))
    return "skipped — outside the configured package scope";
  const version = tag.slice(separator + 1);
  const body = release.body ?? "";
  const existing = readPublication(body);
  if (existing) {
    validatePublication(existing, release);
    if (
      existing.tag !== tag ||
      existing.package !== name ||
      existing.version !== version
    )
      throw Error(
        "Existing publication metadata differs from the draft identity",
      );
    return "skipped — publication metadata already present";
  }
  if (body.includes("<!-- release-publication:v1"))
    throw Error("Malformed publication metadata");
  assertUniqueDraft(release, releases);

  if (!(await api.tagExists(tag))) throw Error("Canonical Git tag is missing");
  if (!release.assets.length)
    throw Error("Draft has no attached archives to verify");
  assertMutableRelease(release);

  const info = {
    schemaVersion: 1,
    tag,
    commit: await api.commit(tag),
    package: name,
    version,
    targets,
  };
  const missing: string[] = [];
  const asset = await verifyReleasePublication(
    release,
    info,
    {
      ...api,
      archive: (asset, info) => api.archive(asset, info, release.assets),
    },
    query,
    (target, status) => {
      if (target.required !== false && status === "version not available")
        missing.push(target.alias);
      report(target, status);
    },
    progress,
  );
  if (!asset)
    return (
      "blocked — version absent from required registries: " +
      missing.sort().join(", ")
    );
  if (dryRun) return "verified (preview)";

  const currentReleases = await api.listReleases();
  const current = currentReleases.find(
    (candidate) => candidate.id === release.id,
  );
  if (
    !current?.draft ||
    current.tag_name !== tag ||
    current.body !== release.body ||
    assetIdentity(current.assets) !== assetIdentity(release.assets)
  )
    throw Error("Draft changed during verification");
  assertMutableRelease(current);
  assertUniqueDraft(current, currentReleases);
  if (!(await api.tagExists(tag)) || (await api.commit(tag)) !== info.commit)
    throw Error("Canonical tag changed during verification");
  const updatedBody = writePublication(body, info);
  const updated = await api.updateBody(release.id, updatedBody);
  if (
    updated.id !== release.id ||
    !updated.draft ||
    updated.tag_name !== tag ||
    updated.body !== updatedBody ||
    assetIdentity(updated.assets) !== assetIdentity(release.assets)
  )
    throw Error("Unexpected release state after writing metadata");
  return "updated — publication metadata recorded";
}

export function stagedReleaseErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
