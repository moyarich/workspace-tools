import { assertMutableRelease } from "../release-finalize/immutable-release-policy.js";
import {
  findCanonicalRelease,
  type ReleaseCandidate,
} from "../release-finalize/find-canonical-release.ts";
import {
  verifyReviewedDraft,
  verifyReleaseBranch,
} from "./publication-guards.ts";

export interface GitHubRelease extends ReleaseCandidate {
  html_url: string;
}
export interface ReleaseRecordApi {
  list(): (GitHubRelease | GitHubRelease[])[];
  get(id: number): GitHubRelease;
  create(fields: Record<string, string | boolean>): GitHubRelease;
  update(id: number, fields: Record<string, string | boolean>): GitHubRelease;
  branchCommit(branch: string): string;
}
export interface ReleaseRecordOptions {
  tag: string;
  name: string;
  notes: string;
  targetRef: string;
  targetCommit: string;
  draft: boolean;
  expectedBranch: string;
  expectedDraftId: string;
  expectedDraftBody: string;
}

/** Reconcile one canonical release without replacing reviewed drafts. */
export function ensureReleaseRecord(
  api: ReleaseRecordApi,
  o: ReleaseRecordOptions,
) {
  const existing = findCanonicalRelease(api.list(), o.tag);
  if (o.expectedBranch)
    verifyReleaseBranch(o.targetCommit, api.branchCommit(o.expectedBranch));
  verifyReviewedDraft(existing, o.expectedDraftId, o.expectedDraftBody);
  let record: GitHubRelease;
  let action: "skipped" | "reused" | "updated" | "created";
  if (existing && !existing.draft) {
    record = existing;
    action = "skipped";
  } else if (o.expectedDraftId) {
    if (
      !existing ||
      !existing.draft ||
      String(existing.id) !== o.expectedDraftId
    )
      throw Error("Selected draft changed or disappeared");
    record = api.get(existing.id);
    if (
      !record.draft ||
      record.id !== existing.id ||
      !findCanonicalRelease([record], o.tag)
    )
      throw Error("Selected draft changed or disappeared");
    verifyReviewedDraft(record, o.expectedDraftId, o.expectedDraftBody);
    if (!o.draft) {
      assertMutableRelease(record);
      if (o.expectedBranch)
        verifyReleaseBranch(o.targetCommit, api.branchCommit(o.expectedBranch));
      api.update(record.id, { tag_name: o.tag, draft: false });
      record = api.get(record.id);
    }
    action = "reused";
  } else if (existing) {
    assertMutableRelease(existing);
    api.update(existing.id, {
      tag_name: o.tag,
      name: o.name,
      body: !o.draft && existing.body ? existing.body : o.notes,
      draft: o.draft,
    });
    record = api.get(existing.id);
    if (record.id !== existing.id)
      throw Error("Selected release identity changed");
    action = o.draft ? "updated" : "reused";
  } else {
    record = api.create({
      tag_name: o.tag,
      name: o.name,
      body: o.notes,
      target_commitish: o.targetRef,
      draft: o.draft,
    });
    action = "created";
  }
  if (
    !Number.isSafeInteger(record.id) ||
    record.id <= 0 ||
    (!record.draft && record.tag_name !== o.tag)
  )
    throw Error("GitHub release returned an unexpected identity");
  const verified = api.get(record.id);
  if (
    verified.id !== record.id ||
    (!verified.draft && verified.tag_name !== o.tag) ||
    verified.draft !== (action === "skipped" ? false : o.draft)
  )
    throw Error(
      "GitHub release is not associated with the expected tag or state",
    );
  return {
    id: verified.id,
    url: verified.html_url,
    status: verified.draft ? "draft" : "published",
    action,
  };
}
