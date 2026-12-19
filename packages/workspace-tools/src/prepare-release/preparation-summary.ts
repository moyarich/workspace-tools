import type { PreparationReportingConfiguration } from "./preparation-reporting-configuration.js";
import type {
  PreparationManifest,
  PreparationReport,
} from "./preparation-report-types.js";
import {
  describePreparationChangelog,
  formatPreparationMarkdownTable,
  escapePreparationMarkdownCell,
} from "./preparation-report-markdown.js";

export interface PreparationSummaryInput {
  manifest: PreparationManifest;
  report: PreparationReport | null;
  config: PreparationReportingConfiguration;
  files: string[];
  notes?: string;
}

/** Render the preparation summary from explicit data without performing I/O. */
export function renderPreparationSummary({
  manifest,
  report,
  config,
  files,
  notes,
}: PreparationSummaryInput): string {
  const details = new Map((report?.packages ?? []).map((p) => [p.name, p]));
  const { enabled, sources } = describePreparationChangelog(config.changelog);
  const effectiveEngine = report ? "changesets" : "native";
  const count = (pattern: RegExp) =>
    files.filter((file) => pattern.test(file)).length;
  const lines = [
    "## Release preparation",
    "",
    "Preparation completed in the runner checkout. Nothing has been published.",
    "",
    "### Configuration",
    "",
    formatPreparationMarkdownTable(
      ["Setting", "Value"],
      [
        ["Effective engine", effectiveEngine],
        ["Package selection", config.selector],
        ["Version mode", config.versionMode],
        ["Version bump", config.versionBump],
        ["Target branch", config.targetBranch],
        [
          "Publication state",
          report
            ? config.verifiedPublicationState
              ? "Verified state input"
              : "Registry discovery"
            : "Native resolver",
        ],
        ["Changelog sources", sources],
        ["Changelog output", enabled ? config.changelog.output : "Disabled"],
        ["Dry run", config.dryRun ? "Yes — no PR" : "No — review PR if needed"],
      ],
    ),
    "",
    "### Prepared packages",
    "",
    manifest.packages.length
      ? formatPreparationMarkdownTable(
          ["Package", "Published", "Current manifest", "Prepared", "Selection"],
          manifest.packages.map((p) => {
            const d = details.get(p.name);
            return [
              p.name,
              d
                ? d.publishedVersion === null
                  ? "Unpublished"
                  : d.publishedVersion
                : "Not reported",
              p.currentVersion,
              p.version,
              d?.reason ?? "Not reported",
            ];
          }),
        )
      : "No packages selected for release.",
    "",
    "### Pending packages",
    "",
    report
      ? report.pending.length
        ? formatPreparationMarkdownTable(
            ["Package", "Disposition"],
            report.pending.map((name) => [
              name,
              report.excludedPending.includes(name)
                ? "Excluded by reviewed state"
                : "Pending",
            ]),
          )
        : "No unresolved or excluded pending packages."
      : "Not reported by the native engine.",
    "",
  ];
  const baselines = (report?.packages ?? []).filter((p) => p.gitBaseline);
  if (baselines.length)
    lines.push(
      "### Git changelog baselines",
      "",
      formatPreparationMarkdownTable(
        ["Package", "Published tag(s)", "History range"],
        baselines.map((p) => [
          p.name,
          p.gitBaseline!.tags.join(", ") || "First release (no tag)",
          p.gitBaseline!.range,
        ]),
      ),
      "",
    );
  lines.push(
    "### Actual file changes",
    "",
    formatPreparationMarkdownTable(
      ["File type", "Changed files"],
      [
        ["Package manifests", count(/(^|\/)package\.json$/)],
        ["Lockfiles", count(/(^|\/)package-lock\.json$/)],
        ["Changelogs", count(/(^|\/)CHANGELOG\.md$/)],
        ["All files", files.length],
      ],
    ),
    "",
  );
  if (files.length)
    lines.push(
      "<details><summary>Changed paths</summary>",
      "",
      ...files.map((file) => "- " + escapePreparationMarkdownCell(file)),
      "",
      "</details>",
      "",
    );
  else lines.push("No repository file changes.", "");

  if (notes !== undefined) {
    lines.push(
      "### Proposed release notes",
      "",
      notes.trim() || "No release notes generated.",
      "",
    );
  } else if (enabled) {
    lines.push(
      "### Proposed release notes",
      "",
      "File mode: review prepared CHANGELOG.md changes in the PR or changed paths above.",
      "",
    );
  }
  lines.push(
    "### Artifacts to upload",
    "",
    "- prepared-release-manifest — original release plan",
    ...(report
      ? [
          "- prepared-release-diagnostics — publication baselines and selection details",
        ]
      : []),
    ...(config.changelog.output !== "file"
      ? ["- prepared-release-notes — generated release notes"]
      : []),
    "",
    "Retention: 30 days.",
    "",
  );

  return lines.join("\n") + "\n";
}
