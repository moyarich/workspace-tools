import { renderMarkdownTable } from "../markdown/render.js";

export interface ReleaseDeleteReport {
  repository: string;
  dryRun: boolean;
  query: string;
  tag: string;
  matchCount: string;
  tagExists: string;
  sha: string;
  releaseExists: string;
  releaseId: string;
  releaseAssets: string;
  releaseDraft: boolean;
  deleteResult: string;
  verifyResult: string;
  jobResult: string;
}

/** Read action inputs from the environment without evaluating shell expressions. */
export function readReleaseDeleteReportEnv(
  env: Record<string, string | undefined>,
): ReleaseDeleteReport {
  return {
    repository: env.GH_REPO ?? "",
    dryRun: env.DRY_RUN === "true",
    query: env.TAG_QUERY ?? "",
    tag: env.SUMMARY_TAG ?? "",
    matchCount: env.SUMMARY_MATCH_COUNT || "0",
    tagExists: env.SUMMARY_TAG_EXISTS || "false",
    sha: env.SUMMARY_SHA ?? "",
    releaseExists: env.SUMMARY_RELEASE_EXISTS || "false",
    releaseId: env.SUMMARY_RELEASE_ID ?? "",
    releaseAssets: env.SUMMARY_RELEASE_ASSETS || "0",
    releaseDraft: env.SUMMARY_RELEASE_DRAFT === "true",
    deleteResult: env.DELETE_RESULT ?? "",
    verifyResult: env.VERIFY_RESULT ?? "",
    jobResult: env.JOB_RESULT ?? "",
  };
}

/** Render deletion results without claiming a mutation was performed in preview. */
export function renderReleaseDeleteReport(report: ReleaseDeleteReport): string {
  const rows: [string, unknown][] = [
    ["Repository", report.repository],
    ["Dry run", report.dryRun],
    ["Search", report.query],
    ["Resolved tag", report.tag || "none"],
    ["Match count", report.matchCount],
    ["Git tag existed", report.tagExists],
    ["Previous tag SHA", report.sha || "none"],
    ["GitHub Release existed", report.releaseExists],
    ["GitHub Release ID", report.releaseId || "none"],
    ["Attached release assets", report.releaseAssets],
  ];
  if (report.dryRun) {
    rows.push(["Cleanup", "preview only"], ["Verification", "not applicable"]);
  } else {
    rows.push(
      ["Cleanup requested", report.deleteResult || "not needed"],
      ["Cleanup verified", report.verifyResult || "not needed"],
    );
  }
  rows.push(
    [
      "Drafts removed",
      !report.dryRun && report.releaseDraft && report.verifyResult === "true"
        ? 1
        : 0,
    ],
    ["Result", report.jobResult || "unknown"],
  );
  return [
    "# Delete release and tag",
    "",
    renderMarkdownTable(["Setting", "Value"], rows),
    "",
  ].join("\n");
}
