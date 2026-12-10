import { expect, test } from "vitest";
import {
  renderStagedBackfillReport,
  renderStagedFinalizationHeader,
  renderStagedFinalizationTotals,
  renderStagedSkippedRelease,
  renderStagedReleaseEntry,
} from "../../src/release-finalize/staged-release-report.js";

test("escapes untrusted staged release and registry labels", () => {
  const report = renderStagedReleaseEntry({
    id: 1,
    label: "pkg\n<script>",
    status: "blocked",
    url: "javascript:alert(1)",
    registryRows: [["npm|other", "unknown"]],
  });
  expect(report).toBe(
    "- pkg &#60;script&#62; (#1): blocked\n  - npm&#124;other: unknown",
  );
});
test("renders an empty metadata recovery inventory", () => {
  expect(renderStagedBackfillReport([])).toBe(
    "## Staged release metadata recovery\n\nNo drafts found.\n",
  );
});

test("renders preview and live batch headers", () => {
  expect(
    renderStagedFinalizationHeader({
      dryRun: true,
      total: 3,
      published: 1,
      drafts: 2,
    }),
  ).toEqual([
    "## Staged release finalization",
    "\nMode: Preview only\n",
    "Found 3 releases: 1 published; 2 drafts in scope.",
  ]);
  expect(
    renderStagedFinalizationHeader({
      dryRun: false,
      total: 0,
      published: 0,
      drafts: 0,
    })[1],
  ).toContain("Publish verified releases");
});

test("aggregates publication and skip counters without changing summary labels", () => {
  const lines = renderStagedFinalizationTotals({
    inspected: 4,
    eligible: 3,
    skipped: 1,
    counts: new Map([
      ["published", 2],
      ["skipped — canonical release already published", 1],
    ]),
    failed: false,
  });
  expect(lines).toContain("Drafts reused and published: 2");
  expect(lines).toContain("Drafts skipped: 2");
  expect(lines).not.toContain(
    "No staged releases require registry verification.",
  );
});

test("escapes skipped release labels", () => {
  expect(
    renderStagedSkippedRelease({
      id: 1,
      label: "<script>",
      duplicate: true,
      assetCount: 0,
    }),
  ).toContain("&#60;script&#62;");
});
