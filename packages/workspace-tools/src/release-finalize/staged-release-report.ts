import { escapeMarkdownCell } from "../markdown/render.js";

export interface StagedReleaseReportEntry {
  id: number;
  label: string;
  status: string;
  url?: string;
  registryRows: readonly (readonly [string, string])[];
}

/** Render release and registry outcomes without exposing dynamic Markdown syntax. */
export function renderStagedReleaseEntry(
  entry: StagedReleaseReportEntry,
): string {
  const label = escapeMarkdownCell(entry.label);
  let url: URL | undefined;
  try {
    const candidate = new URL(entry.url ?? "");
    if (
      candidate.protocol === "https:" &&
      !candidate.username &&
      !candidate.password
    )
      url = candidate;
  } catch {
    // Invalid URLs are rendered as plain release labels.
  }
  const title = url
    ? "[" +
      label +
      "](<" +
      url.href.replaceAll("<", "%3C").replaceAll(">", "%3E") +
      ">)"
    : label + " (#" + entry.id + ")";
  return [
    "- " + title + ": " + escapeMarkdownCell(entry.status),
    ...entry.registryRows.map(
      ([alias, status]) =>
        "  - " + escapeMarkdownCell(alias) + ": " + escapeMarkdownCell(status),
    ),
  ].join("\n");
}

/** Render metadata recovery outcomes as a single summary. */
export function renderStagedBackfillReport(
  entries: readonly StagedReleaseReportEntry[],
): string {
  return [
    "## Staged release metadata recovery",
    "",
    ...(entries.length
      ? entries.map(renderStagedReleaseEntry)
      : ["No drafts found."]),
    "",
  ].join("\n");
}

export interface StagedFinalizationHeader {
  dryRun: boolean;
  total: number;
  published: number;
  drafts: number;
}

/** Render the batch header as lines suitable for incremental reporting. */
export function renderStagedFinalizationHeader(
  input: StagedFinalizationHeader,
): string[] {
  return [
    "## Staged release finalization",
    "\nMode: " +
      (input.dryRun ? "Preview only" : "Publish verified releases") +
      "\n",
    "Found " +
      input.total +
      " releases: " +
      input.published +
      " published; " +
      input.drafts +
      " drafts in scope.",
  ];
}

export interface StagedSkippedRelease {
  id: number;
  label: string;
  duplicate: boolean;
  assetCount: number;
}

/** Render a skipped draft without claiming registry verification occurred. */
export function renderStagedSkippedRelease(
  input: StagedSkippedRelease,
): string {
  return (
    "- Release #" +
    input.id +
    " (" +
    escapeMarkdownCell(input.label) +
    "): skipped — " +
    (input.duplicate
      ? "version already published (duplicate draft)"
      : "no publication metadata; " +
        input.assetCount +
        " assets; registry destinations unknown; no registry query performed")
  );
}

export interface StagedFinalizationTotals {
  inspected: number;
  eligible: number;
  skipped: number;
  counts: ReadonlyMap<string, number>;
  failed: boolean;
}

/** Render aggregate counters, retaining the existing batch summary contract. */
export function renderStagedFinalizationTotals(
  input: StagedFinalizationTotals,
): string[] {
  const { inspected, eligible, skipped, counts, failed } = input;
  return [
    "\nDrafts inspected: " +
      inspected +
      "; staged releases: " +
      eligible +
      "; skipped: " +
      skipped +
      ".",
    "\nDrafts created: 0",
    "Drafts updated: 0",
    "Drafts reused and published: " + (counts.get("published") ?? 0),
    "Drafts skipped: " +
      (skipped +
        (counts.get("skipped — canonical release already published") ?? 0)),
    "Drafts removed: 0",
    ...Array.from(
      counts,
      ([status, count]) => "- " + escapeMarkdownCell(status) + ": " + count,
    ),
    ...(!eligible && !failed
      ? ["No staged releases require registry verification."]
      : []),
  ];
}
