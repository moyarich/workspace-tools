export interface DraftConfigOptions {
  nameTemplate: string;
  tag: string;
  tagPrefix: string;
  packageName: string;
  packageDirectory: string;
  includePaths: string[];
  version: string;
}

/** Render the version-matched template for a package or repository draft. */
export function renderReleaseDrafterConfig(
  template: string,
  options: DraftConfigOptions,
): string {
  const {
    nameTemplate,
    tag,
    tagPrefix,
    packageName,
    packageDirectory,
    includePaths,
    version,
  } = options;
  const versionToken = version || "$RESOLVED_VERSION";
  const releaseName = nameTemplate
    .replaceAll("{{VERSION}}", versionToken)
    .replaceAll("$RESOLVED_VERSION", versionToken);
  const releaseTag = tag || tagPrefix + versionToken;
  const packageScoped = packageDirectory && packageDirectory !== ".";
  const paths = includePaths.length
    ? includePaths
    : [packageScoped ? packageDirectory + "/**" : "**"];
  const pathsYaml = paths
    .map((path) => "        - " + JSON.stringify(path))
    .join("\n");
  const filter =
    packageName || packageScoped || includePaths.length
      ? "  - type: pre-include\n    when:\n      paths:\n" + pathsYaml + "\n\n"
      : "";
  const marker = packageName
    ? "  <!-- release-draft-sync:candidate package=" + packageName + " -->\n\n"
    : "";
  return template
    .replaceAll("{{PACKAGE_FILTER}}", filter)
    .replaceAll("{{PACKAGE_MARKER}}", marker)
    .replaceAll("{{PACKAGE_NAME}}", packageName)
    .replaceAll("{{PACKAGE_DIRECTORY}}", packageDirectory)
    .replaceAll("{{PACKAGE_PATHS}}", pathsYaml)
    .replaceAll("{{RELEASE_NAME_TEMPLATE}}", releaseName)
    .replaceAll("{{TAG_TEMPLATE}}", releaseTag)
    .replaceAll("{{TAG_PREFIX}}", tagPrefix);
}
