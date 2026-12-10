import type { PreparationChangelogConfiguration } from "./preparation-reporting-configuration.js";
export const escapePreparationMarkdownCell = (value: unknown) =>
  String(value ?? "—")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\|/g, "&#124;")
    .replace(/\x60/g, "&#96;")
    .replace(/[\r\n]/g, " ");
export const formatPreparationMarkdownTable = (
  head: string[],
  rows: unknown[][],
) =>
  [
    "| " + head.join(" | ") + " |",
    "| " + head.map(() => "---").join(" | ") + " |",
    ...rows.map(
      (row) => "| " + row.map(escapePreparationMarkdownCell).join(" | ") + " |",
    ),
  ].join("\n");

/** Resolve the reporting description from explicit configuration. */
export function describePreparationChangelog(
  config: PreparationChangelogConfiguration,
) {
  const enabled =
    config.requested ||
    config.fromGit ||
    config.output !== "file" ||
    config.reviewedNotes;
  const sources = !enabled
    ? "Disabled"
    : config.fromGit
      ? "Unreleased, reviewed, dependency and Git notes"
      : "Curated, draft, scoped history fallback and dependency notes";
  return { enabled, sources };
}
