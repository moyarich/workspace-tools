/** Release body decisions with all external data supplied by the caller. */
import { hasMeaningfulGeneratedBody } from "./release-note-rules.js";
import {
  splitGeneratedRegion,
  pullRequestMarkers,
  generatedEntries,
  appendCategoryEntries,
  mergeGeneratedEntries,
  generatedRegion,
  ensureMetadata,
} from "./reconcile-rules.js";

export type ReleaseBodyInputs = {
  existingBody: string;
  generatedBody: string;
  curatedNotes: string;
  commitNotes: string;
  targetKey: string;
  seedSha: string;
};

function resolveInitialSeed(options: ReleaseBodyInputs) {
  if (options.curatedNotes)
    return { source: "changelog", body: options.curatedNotes };
  const generated = options.generatedBody.trim();
  if (hasMeaningfulGeneratedBody(generated)) {
    return { source: "release-drafter", body: generatedRegion(generated) };
  }
  const commits = options.commitNotes;
  if (commits) {
    return {
      source: "commits",
      body: `## Release notes

${commits}`,
    };
  }
  return { source: "missing", body: "" };
}
export function reconcileReleaseBody(options: ReleaseBodyInputs): string {
  const existing = options.existingBody.trim();
  const generated = options.generatedBody.trim();

  // Existing draft notes are authoritative. The changelog only seeds a new draft.
  if (!existing) {
    const seed = resolveInitialSeed(options);
    if (seed.source === "missing") {
      process.stderr.write(`Missing release notes: ${options.targetKey}\n`);
    }
    return ensureMetadata(
      seed.body,
      options.targetKey,
      options.seedSha,
      seed.source,
    );
  }
  let body = existing;
  const split = splitGeneratedRegion(body);
  if (hasMeaningfulGeneratedBody(generated)) {
    if (split) {
      const mergedGenerated = mergeGeneratedEntries(split.generated, generated);
      body = [split.before, generatedRegion(mergedGenerated), split.after]
        .filter(Boolean)
        .join("\n\n");
    } else {
      const existingMarkers = pullRequestMarkers(body);
      let managed = "";
      for (const [category, entries] of generatedEntries(generated)) {
        const missing = entries.filter((entry) => {
          const match = entry.match(/release-draft-sync:pr=(\d+)/);
          return match && !existingMarkers.has(match[1]);
        });
        managed = appendCategoryEntries(managed, category, missing);
      }
      if (managed) {
        body = `${body.trim()}

${generatedRegion(managed)}`;
      }
    }
  }
  return ensureMetadata(body, options.targetKey, options.seedSha, "existing");
}
