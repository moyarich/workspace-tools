/** Guard a reviewed draft against replacement, publication, or content drift. */
export function verifyReviewedDraft(
  release: { id: number | string; draft: boolean; body?: string | null } | null,
  expectedId: string,
  expectedBody: string,
): void {
  if (!expectedBody) return;
  if (
    !release ||
    release.draft !== true ||
    String(release.id) !== expectedId ||
    (release.body ?? "").trimEnd() !== expectedBody.trimEnd()
  )
    throw Error("Reviewed draft changed or disappeared");
}

/** Ensure the branch still identifies the verified source commit. */
export function verifyReleaseBranch(
  expectedCommit: string,
  liveCommit: string,
): void {
  if (!/^[a-f0-9]{40}$/.test(expectedCommit) || expectedCommit !== liveCommit)
    throw Error("Release branch advanced or invalid commit identity");
}

/** Validate release inputs before any tag or release mutation. */
export function validateReleaseInputs(
  env: Record<string, string | undefined>,
  changelogExists: boolean,
): void {
  const {
    TARGET_SCOPE: scope = "",
    ARTIFACT_TYPE: artifact = "",
    VERSION: version = "",
    RELEASE_TAG: tag = "",
    RELEASE_NAME: name = "",
    EXISTING_DRAFT_ID: id = "",
    EXPECTED_DRAFT_BODY: body = "",
    EXPECTED_BRANCH: branch = "",
    CREATE_TAG: createTag = "",
    DRAFT: draft = "",
    RELEASE_NOTES: notes = "",
    CHANGELOG_FILE: changelog = "",
    UPDATE_MAJOR_TAG: updateMajor = "",
    MAJOR_TAG: major = "",
  } = env;
  if (scope || artifact) {
    if (scope === "repository" && artifact === "none") {
      if (tag !== "v" + version)
        throw Error("Repository tag must be v" + version);
      if (
        draft === "false" &&
        (!id || !body || !branch || createTag !== "true")
      )
        throw Error(
          "Repository publication requires a reviewed draft ID, body, branch and immutable tag creation",
        );
    } else if (
      scope !== "package" ||
      !["npm", "vscode", "browser"].includes(artifact)
    )
      throw Error("Unsupported release scope and artifact type combination");
  }
  if (
    !/^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/.test(
      version,
    )
  )
    throw Error("Release version must be valid SemVer without a leading v.");
  if (id && !/^[1-9][0-9]*$/.test(id)) throw Error("Invalid existing draft ID");
  if (!tag) throw Error("release-tag is required.");
  if (!name) throw Error("release-name is required.");
  if (!id && !notes && !changelogExists)
    throw Error("Changelog not found: " + changelog);
  if (updateMajor === "true" && !major)
    throw Error("major-tag is required when update-major-tag is enabled.");
}
