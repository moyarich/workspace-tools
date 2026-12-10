/** Validate a published repository release before using its immutable workflow ref. */
export function verifyWorkflowRelease(
  tag: string,
  release: { tag_name: string; draft: boolean; prerelease: boolean },
  commit: string,
): string {
  if (
    !/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag) ||
    release.tag_name !== tag ||
    release.draft !== false ||
    release.prerelease !== false ||
    !/^[a-f0-9]{40}$/.test(commit)
  )
    throw Error(
      "Expected a published stable repository release and resolved tag commit",
    );
  return tag;
}

/** Rewrite only upstream reusable workflow/action references; preserve unrelated refs and formatting. */
export function pinWorkflowReferences(text: string, tag: string): string {
  if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag))
    throw Error("Invalid repository release tag");
  return text.replace(
    /^(\s*(?:-\s+)?uses:\s*['"]?moyarich\/reusable-workflows\/(?:\.github\/workflows\/[^\s@'"]+|actions\/[^\s@'"]+)@)([^\s'"#]+)(?=['"]?\s*(?:#.*)?$)/gm,
    "$1" + tag,
  );
}
