import { renderMarkdownTable } from "../markdown/render.js";
import type { ReleaseTagMoveResult } from "./release-tag-move.js";

/** Render a tag movement result independently of the CLI output adapter. */
export function renderReleaseTagMoveReport(
  tag: string,
  result: ReleaseTagMoveResult,
): string {
  return [
    "## Release tag",
    "",
    renderMarkdownTable(
      ["Setting", "Value"],
      [
        ["Tag", tag],
        ["Previous commit", result.previous || "missing"],
        ["Requested commit", result.commit],
        ["Dry run", result.dryRun],
      ],
    ),
    "",
  ].join("\n");
}
