/** Extract the exact version section, retaining its heading for publication.
 * Unlike draft generation, publication never falls back to Unreleased.
 */
export function publicationChangelogSection(
  markdown: string,
  version: string,
): string {
  const lines = markdown.split(/\r?\n/);
  let fence: string | undefined;
  let start = -1;
  let end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (
        marker[1][0] === fence[0] &&
        marker[1].length >= fence.length &&
        !marker[2].trim()
      )
        fence = undefined;
      continue;
    }
    if (fence || !/^##[ \t]+/.test(line)) continue;
    const heading = line.replace(/^##[ \t]+/, "").trim();
    const matches =
      heading === "[" + version + "]" ||
      heading.startsWith("[" + version + "] ") ||
      heading === version ||
      heading.startsWith(version + " ");
    if (start >= 0) {
      end = i;
      break;
    }
    if (matches) start = i;
  }
  return start < 0 ? "" : lines.slice(start, end).join("\n").trimEnd();
}

/** Resolve publication notes without generating or modifying reviewed content. */
export function resolvePublicationContent(options: {
  changelog: string;
  version: string;
  override: string;
  existingDraftBody?: string;
}) {
  const section = publicationChangelogSection(
    options.changelog,
    options.version,
  );
  const source =
    options.existingDraftBody !== undefined
      ? "existing-draft"
      : options.override
        ? "override"
        : "changelog";
  const content = options.existingDraftBody ?? (options.override || section);
  if (!content && source !== "existing-draft")
    throw Error(
      "No release section for " +
        options.version +
        " and no release-notes override was supplied.",
    );
  return { section, content, source };
}
