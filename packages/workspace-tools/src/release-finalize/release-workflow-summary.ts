import { escapeMarkdownCell, renderMarkdownTable } from "../markdown/render.js";

export type ReleaseWorkflowSummaryEnvironment = Record<
  string,
  string | undefined
>;

/** Render npm preparation outcome without executing workflow-provided values. */
export function renderNpmPreparationSummary(
  env: ReleaseWorkflowSummaryEnvironment,
): string {
  return [
    "## Prepare release",
    "",
    renderMarkdownTable(
      ["Setting", "Value"],
      [
        ["Package", env.PACKAGE_SELECTOR],
        ["Target branch", env.TARGET_BRANCH],
        ["Preparation branch", env.PREPARE_BRANCH || "not created"],
        ["Version", env.PACKAGE_VERSION || "unresolved"],
        ["Pull request", env.PULL_REQUEST_URL || "not created"],
        ["Result", env.JOB_RESULT || "unresolved"],
      ],
    ),
    "",
  ].join("\n");
}

/** Render release outcome and the resolved Markdown content. */
export function renderGitHubReleaseSummary(
  env: ReleaseWorkflowSummaryEnvironment,
  changelog = "",
  content = "",
): string {
  const preview = env.DRY_RUN === "true";
  const failed = env.VALIDATION_OUTCOME === "failure";
  const rows: [string, string | undefined][] = [
    ["Target scope", env.TARGET_SCOPE || "legacy"],
    ["Artifact type", env.ARTIFACT_TYPE || "legacy"],
    ["Version", env.VERSION],
    ["Immutable tag", env.RELEASE_TAG],
    ["Release name", env.RELEASE_NAME],
    ["Target ref", env.TARGET_REF],
    ["Dry run", env.DRY_RUN],
    ["Create immutable tag", env.CREATE_TAG],
    ["Major alias", env.MAJOR_TAG],
    ["Update major alias", env.UPDATE_MAJOR_TAG],
    ["Final release state", env.DRAFT === "true" ? "draft" : "published"],
    ["Release content source", env.CONTENT_SOURCE || "unresolved"],
    [
      "Result",
      failed
        ? "failed validation"
        : preview
          ? "preview"
          : env.RELEASE_STATUS || "unresolved",
    ],
  ];
  if (!failed && preview && env.TAG_CONFLICT === "true")
    rows.push([
      "Existing tag",
      "Points to a different commit; real release would be blocked",
    ]);
  rows.push([
    "GitHub Release",
    failed || preview ? "not mutated" : env.RELEASE_URL || "unavailable",
  ]);
  return [
    "",
    "Draft lifecycle outcome: **" +
      escapeMarkdownCell(env.RELEASE_ACTION || "skipped") +
      "**. Drafts removed: 0.",
    "",
    "# GitHub Release",
    "",
    renderMarkdownTable(["Setting", "Value"], rows),
    "",
    "## CHANGELOG.md content",
    "",
    changelog ||
      "> No matching CHANGELOG.md section was found for " +
        escapeMarkdownCell(env.VERSION) +
        ".",
    "",
    "## GitHub Release content",
    "",
    content || "> Release content could not be resolved.",
    "",
  ].join("\n");
}
