import { findCanonicalRelease } from "../../src/release-finalize/find-canonical-release.ts";
import { artifactName } from "../../src/release-publication/release-artifact.ts";
import { test, expect } from "vitest";
import {
  backfillRelease,
  finalizeRelease,
  readPublication,
  recordPendingPublication,
  writePublication,
  verifyRegistryDist,
} from "../../src/release-finalize/finalize-staged-releases.ts";
const info = {
  schemaVersion: 1,
  tag: "@example/pkg@0.2.0",
  commit: "a".repeat(40),
  package: "@example/pkg",
  version: "0.2.0",
  targets: [
    {
      alias: "npm",
      url: "https://registry.npmjs.org",
      tokenSource: "npm-token",
    },
    {
      alias: "github",
      url: "https://npm.pkg.github.com",
      tokenSource: "github-token",
    },
  ],
};
const registryChecksum = "a".repeat(40);
const registryDist = { shasum: registryChecksum };
const release = {
  id: 2,
  tag_name: info.tag,
  name: "Package v0.2.0",
  draft: true,
  body: writePublication("Curated notes", info),
  assets: [
    {
      id: 3,
      name: "example-pkg-0.2.0.tgz",
      state: "uploaded",
      digest: "sha256:test",
    },
  ],
};
test("release metadata preserves curated notes and is idempotent", () => {
  expect(readPublication(release.body)).toEqual(info);
  expect(release.body.startsWith("Curated notes")).toBe(true);
  expect(writePublication(release.body, info)).toBe(release.body);
  expect(() =>
    writePublication(release.body, { ...info, commit: "b".repeat(40) }),
  ).toThrow();
});
test("finalizes only marked drafts with canonical archives and all registries verified", async () => {
  let count = 0;
  const api = {
    listReleases: async () => [release],
    release: async () => release,
    commit: async () => info.commit,
    archive: async () => ({ sha1: registryChecksum }),
    publish: async (id, tag) => {
      expect(id).toBe(2);
      expect(tag).toBe(info.tag);
      count++;
    },
  };
  expect(
    await finalizeRelease(
      { ...release, body: "Unprepared candidate" },
      api,
      async () => registryDist,
      false,
    ),
  ).toBe("skipped");
  expect(
    await finalizeRelease(
      release,
      api,
      async (_, t) => t.alias === "github" && registryDist,
      false,
    ),
  ).toBe("awaiting registry publication");
  expect(
    await finalizeRelease(release, api, async () => registryDist, true),
  ).toBe("ready (preview)");
  expect(count).toBe(0);
  expect(
    await finalizeRelease(release, api, async () => registryDist, false),
  ).toBe("published");
  expect(count).toBe(1);
  await expect(
    finalizeRelease(
      { ...release, assets: [] },
      api,
      async () => registryDist,
      false,
    ),
  ).rejects.toThrow();
  await expect(
    finalizeRelease(
      release,
      { ...api, commit: async () => "changed" },
      async () => registryDist,
      false,
    ),
  ).rejects.toThrow();
});

test("temporary GitHub draft tags retain canonical publication identity", async () => {
  const draft = { ...release, tag_name: "opaque-draft-identity" };
  const published = [];
  const api = {
    listReleases: async () => [draft],
    release: async () => draft,
    tagExists: async (tag) => tag === "v9.9.9",
    commit: async () => info.commit,
    archive: async () => ({ sha1: registryChecksum }),
    publish: async (id, tag) => published.push({ id, tag }),
  };
  expect(
    await finalizeRelease(draft, api, async () => registryDist, true),
  ).toBe("ready (preview)");
  expect(published).toEqual([]);
  expect(await finalizeRelease(draft, api, async () => false, false)).toBe(
    "awaiting registry publication",
  );
  expect(
    await finalizeRelease(draft, api, async () => registryDist, false),
  ).toBe("published");
  expect(published).toEqual([{ id: draft.id, tag: info.tag }]);
  await expect(
    finalizeRelease(
      { ...draft, tag_name: "v9.9.9" },
      api,
      async () => registryDist,
      false,
    ),
  ).rejects.toThrow("Draft refers to a different existing Git tag");
  await expect(
    finalizeRelease(
      draft,
      { ...api, commit: async () => "changed" },
      async () => registryDist,
      false,
    ),
  ).rejects.toThrow("Canonical tag changed");
});

test("verifies registry dist objects and singleton arrays", () => {
  const archive = {
    sha1: "70847a21b9195cf425136190161d13af20e8c541",
    integrity:
      "sha512-RFQE91JqIisvNVUxfMTL00P7Eca7qP6WtpvXUEqU/76bkmRGcY7CKGL5HOdpau+u2WmzpkVgqMHGKKeHYXO/hA==",
  };
  const dist = { shasum: archive.sha1, integrity: archive.integrity };
  expect(verifyRegistryDist(dist, archive, "npm")).toBe(true);
  expect(verifyRegistryDist([dist], archive, "npm")).toBe(true);
  expect(
    verifyRegistryDist([{ shasum: archive.sha1 }], archive, "github"),
  ).toBe(true);
  for (const value of [
    [],
    [dist, dist],
    [null],
    [[dist]],
    {},
    null,
    { shasum: "wrong" },
    { ...dist, integrity: "wrong" },
  ]) {
    expect(() => verifyRegistryDist(value, archive, "npm")).toThrow();
  }
  expect(() => verifyRegistryDist({}, {}, "npm")).toThrow();
});

test("pending required registries defer archive download; optional failures do not block", async () => {
  const marked = {
    ...release,
    body: writePublication("Notes", {
      ...info,
      targets: [info.targets[0], { ...info.targets[1], required: false }],
    }),
  };
  let downloads = 0;
  const api = {
    listReleases: async () => [marked],
    release: async () => marked,
    commit: async () => info.commit,
    archive: async () => {
      downloads++;
      return { sha1: registryChecksum };
    },
    publish: async () => {},
  };
  expect(await finalizeRelease(marked, api, async () => false, false)).toBe(
    "awaiting registry publication",
  );
  expect(downloads).toBe(0);
  expect(
    await finalizeRelease(
      marked,
      api,
      async (_, target) => {
        if (target.required === false) throw Error("optional unavailable");
        return registryDist;
      },
      false,
    ),
  ).toBe("published");
  expect(downloads).toBe(1);
});

test("reports live registry queries and archive verification before performing them", async () => {
  const events = [];
  const archive = { integrity: "sha512-example" };
  const api = {
    commit: async () => info.commit,
    listReleases: async () => [release],
    release: async () => release,
    archive: async () => {
      expect(
        events.some((e) =>
          e.startsWith("Download and verify canonical archive"),
        ),
      ).toBe(true);
      return archive;
    },
    publish: async () => {
      throw Error("Dry run must not publish");
    },
  };
  const result = await finalizeRelease(
    release,
    api,
    async (_, target) => {
      expect(events).toContain(
        target.alias + ": checking version availability (required)",
      );
      return { integrity: archive.integrity };
    },
    true,
    (target, status) => events.push(target.alias + ": " + status),
    (message) => events.push(message),
  );
  expect(result).toBe("ready (preview)");
  expect(events).toContain("npm: checksum verified");
  expect(events).toContain("github: checksum verified");
  expect(events).toContain(
    "Dry run: all required checks passed; no release changes made",
  );
});

test("backfill records both required registry targets only after verifying their checksums", async () => {
  const draft = { ...release, body: "Curated notes" };
  const sha1 = "a".repeat(40);
  const writes = [];
  const options = {
    release: draft,
    releases: [draft],
    packagePattern: /^@example\/pkg$/,
    targets: info.targets,
    dryRun: false,
    api: {
      commit: async () => info.commit,
      tagExists: async () => true,
      archive: async (asset, identity, companions) => {
        expect(asset).toBe(draft.assets[0]);
        expect(identity).toEqual(info);
        expect(companions).toEqual(draft.assets);
        return { sha1 };
      },
      listReleases: async () => [draft],
      updateBody: async (id, body) => {
        expect(id).toBe(draft.id);
        writes.push(body);
        return { ...draft, body };
      },
    },
  };
  const published = async () => ({ shasum: sha1 });
  expect(
    await backfillRelease({ ...options, query: published, dryRun: true }),
  ).toBe("verified (preview)");
  expect(
    await backfillRelease({
      ...options,
      query: async (_, target) => target.alias === "npm" && published(),
    }),
  ).toBe("blocked — version absent from required registries: github");
  await expect(
    backfillRelease({
      ...options,
      query: async (_, target) => ({
        shasum: target.alias === "npm" ? sha1 : "wrong",
      }),
    }),
  ).rejects.toThrow(
    "Published artifact differs or checksum unavailable: github",
  );
  await expect(
    backfillRelease({
      ...options,
      query: published,
      releases: [draft, { ...draft, id: 9, draft: false }],
    }),
  ).rejects.toThrow("Canonical tag already has a published GitHub release");
  expect(writes).toEqual([]);
  expect(await backfillRelease({ ...options, query: published })).toBe(
    "updated — publication metadata recorded",
  );
  expect(writes).toEqual([writePublication(draft.body, info)]);
  expect(
    await backfillRelease({
      ...options,
      release: { ...draft, body: writes[0] },
      query: published,
    }),
  ).toBe("skipped — publication metadata already present");
  expect(writes).toHaveLength(1);
});

test("the scheduled finalizer completes the draft after asynchronous npm approval", async () => {
  const taggedDraft = { ...release, body: "Curated notes", assets: [] };
  let draft = taggedDraft;
  expect(findCanonicalRelease([draft], info.tag)).toBe(taggedDraft);
  const filename = artifactName({
    type: "npm",
    name: info.package,
    version: info.version,
  });
  draft = { ...draft, assets: [{ ...release.assets[0], name: filename }] };

  const checksum = "a".repeat(40);
  let availableOnNpm = false;
  let publications = 0;
  const api = {
    commit: async () => info.commit,
    tagExists: async () => true,
    archive: async (asset) => {
      expect(asset.name).toBe(filename);
      return { sha1: checksum };
    },
    listReleases: async () => [draft],
    release: async () => draft,
    updateBody: async (id, body) => {
      expect(id).toBe(draft.id);
      draft = { ...draft, body };
      return draft;
    },
    publish: async (id, tag) => {
      expect(id).toBe(draft.id);
      expect(tag).toBe(info.tag);
      publications++;
      draft = { ...draft, draft: false };
    },
  };
  const query = async (_, target) =>
    target.alias === "github" || availableOnNpm ? { shasum: checksum } : false;

  await recordPendingPublication(draft, info, api);
  expect(draft.draft).toBe(true);
  expect(readPublication(draft.body)).toEqual(info);
  expect(await finalizeRelease(draft, api, query, false)).toBe(
    "awaiting registry publication",
  );
  expect(publications).toBe(0);

  availableOnNpm = true;
  expect(await finalizeRelease(draft, api, query, true)).toBe(
    "ready (preview)",
  );
  expect(draft.draft).toBe(true);
  expect(await finalizeRelease(draft, api, query, false)).toBe("published");
  expect(publications).toBe(1);
  expect(await finalizeRelease(draft, api, query, false)).toBe("skipped");
});

test("a published release takes precedence over a marked duplicate draft", async () => {
  const published = { ...release, id: 99, draft: false };
  expect(findCanonicalRelease([release, published], info.tag)).toBe(published);
  expect(
    await finalizeRelease(
      release,
      {
        listReleases: async () => [release, published],
        publish: async () => {
          throw Error("Duplicate must never publish");
        },
      },
      async () => {
        throw Error("Duplicate must skip before querying registries");
      },
      false,
    ),
  ).toBe("skipped — canonical release already published");
});

test("a competing publication found in the final check prevents a second write", async () => {
  const published = { ...release, id: 99, draft: false };
  let reads = 0;
  const status = await finalizeRelease(
    release,
    {
      listReleases: async () =>
        ++reads === 1 ? [release] : [release, published],
      commit: async () => info.commit,
      archive: async () => ({ sha1: registryChecksum }),
      release: async () => release,
      publish: async () => {
        throw Error("A release already owns the tag");
      },
    },
    async () => registryDist,
    false,
  );
  expect(status).toBe("skipped — canonical release already published");
  expect(reads).toBe(2);
});

test("npm finalization rejects availability without archive checksum evidence", async () => {
  const api = {
    listReleases: async () => [release],
    release: async () => release,
    commit: async () => info.commit,
    archive: async () => ({ sha1: registryChecksum }),
    publish: async () => {
      throw Error("Unverified publication must never write");
    },
  };
  for (const dryRun of [true, false]) {
    await expect(
      finalizeRelease(release, api, async () => true, dryRun),
    ).rejects.toThrow("Published artifact differs or checksum unavailable");
  }
});

test("all-optional publication metadata cannot authorize finalization", async () => {
  const optional = {
    ...info,
    targets: info.targets.map((target) => ({ ...target, required: false })),
  };
  const draft = { ...release, body: writePublication("Notes", optional) };
  const api = {
    listReleases: async () => [draft],
    commit: async () => {
      throw Error("Invalid policy must not reach tag verification");
    },
    publish: async () => {
      throw Error("Invalid policy must never publish");
    },
  };
  for (const dryRun of [true, false]) {
    await expect(
      finalizeRelease(draft, api, async () => false, dryRun),
    ).rejects.toThrow(
      "Publication metadata requires at least one required registry",
    );
  }
  await expect(recordPendingPublication(draft, optional, api)).rejects.toThrow(
    "Publication metadata requires at least one required registry",
  );
});
