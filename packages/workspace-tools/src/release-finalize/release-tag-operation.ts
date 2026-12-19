import { resolveGitCommit, isFullGitSha } from "../git/reference.js";
import { assertMutableRelease } from "./immutable-release-policy.js";
import {
  createReleaseTagMoveApi,
  type ReleaseTagMoveApi,
} from "./release-tag-move.js";
import { requireKnownGitHubTagRef } from "./github-tag-ref.js";

export type ReleaseTagOperation = "create" | "verify" | "move-major";

/** Create or verify an immutable release tag, or move a mutable major alias using a lease. */
export function executeReleaseTagOperation(
  api: ReleaseTagMoveApi,
  operation: ReleaseTagOperation,
  tag: string,
): void {
  if (!tag || tag.startsWith("-") || /[\r\n\0]/.test(tag))
    throw Error("Invalid release tag");
  const ref = "refs/tags/" + tag;
  api.git(["check-ref-format", ref]);
  const head = resolveGitCommit(api.git, "HEAD");
  const before = requireKnownGitHubTagRef(api.ref(tag));
  if (operation === "verify") {
    if (before.state !== "present") throw Error("Release tag does not exist");
    api.git(["fetch", "origin", ref + ":" + ref, "--force"]);
    if (resolveGitCommit(api.git, ref) !== head)
      throw Error("Release tag does not point to the requested target commit");
    return;
  }
  if (operation !== "create" && operation !== "move-major")
    throw Error("Invalid release tag operation");
  for (const release of api
    .releases()
    .filter((record) => record.tag_name === tag))
    assertMutableRelease(release);
  if (operation === "create" && before.state !== "absent")
    throw Error("Release tag already exists");
  const expected = before.state === "present" ? before.sha : "";
  if (expected && !isFullGitSha(expected))
    throw Error("Invalid remote tag SHA");
  api.git([
    "push",
    "--force-with-lease=" + ref + ":" + expected,
    "origin",
    head + ":" + ref,
  ]);
  const after = requireKnownGitHubTagRef(api.ref(tag));
  if (after.state !== "present" || after.sha !== head)
    throw Error("Release tag mutation not confirmed");
}

/** Execute a repository-scoped release tag operation with the shared GitHub API. */
export function runReleaseTagOperation(
  repository: string,
  operation: ReleaseTagOperation,
  tag: string,
): void {
  executeReleaseTagOperation(
    createReleaseTagMoveApi(repository),
    operation,
    tag,
  );
}
