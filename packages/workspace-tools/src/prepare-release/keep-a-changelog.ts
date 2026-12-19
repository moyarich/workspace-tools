// Structural adapter. Accept canonical Keep a Changelog
// documents, reject ambiguous inputs rather than rewriting historical sections.
const categories = [
  "Added",
  "Changed",
  "Deprecated",
  "Removed",
  "Fixed",
  "Security",
];

function sections(markdown: string) {
  const matches = [...markdown.matchAll(/^## (.+)$/gm)];
  return matches.map((match, index) => ({
    heading: match[1].trim(),
    start: match.index,
    end: matches[index + 1]?.index ?? markdown.length,
    body: markdown.slice(
      match.index + match[0].length,
      matches[index + 1]?.index ?? markdown.length,
    ),
  }));
}

function notes(body: string) {
  const result = new Map<string, string[]>();
  let category: string | undefined;
  let entry: string[] | undefined;
  for (const line of body.trim().split("\n")) {
    if (!line.trim()) continue;
    if (line.startsWith("### ")) {
      entry = undefined;
      category = line.slice(4).trim();
      if (!categories.includes(category))
        throw new Error("Unsupported note category: " + category);
      if (!result.has(category)) result.set(category, []);
    } else if (category && line.startsWith("- ")) {
      entry = result.get(category)!;
      entry.push(line);
    } else if (entry && /^ {2,}\S/.test(line)) {
      entry[entry.length - 1] += "\n" + line;
    } else {
      throw new Error("Unsupported note structure: " + line);
    }
  }
  return result;
}

// generatedNotes is extracted from Changesets output by the caller. Explicit
// categories are supplied by the release request, not inferred from bump type.
/** Optional GitHub comparison link context. */
export interface ChangelogLinks {
  repository: string;
  tag: string;
  previousTag?: string;
}

/** Finalize the unreleased section while preserving historical entries. */
export function finalizeChangelog(
  original: string,
  version: string,
  generatedNotes = "",
  links?: ChangelogLinks,
  date = new Date().toISOString().slice(0, 10),
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    throw new Error("Invalid release date");
  if (!original.trim()) original = "# Changelog\n\n## [Unreleased]\n";
  if (!/^\d+\.\d+\.\d+$/.test(version))
    throw new Error("Expected stable version");
  if (original.includes("\r") || /^\s*```|^\s*~~~/m.test(original)) {
    throw new Error("Unsupported changelog formatting");
  }
  const entries = sections(original);
  const unreleased = entries.filter((s) => s.heading === "[Unreleased]");
  if (unreleased.length !== 1 || entries[0] !== unreleased[0])
    throw new Error("Expected one leading Unreleased section");
  const target = entries.filter((s) =>
    new RegExp("^\\[" + version.replaceAll(".", "\\.") + "\\](?:\\s|$)").test(
      s.heading,
    ),
  );
  if (target.length > 1) throw new Error("Duplicate target version");
  const pending = notes(unreleased[0].body);
  const generated = notes(generatedNotes);
  if (target.length) {
    if (pending.size)
      throw new Error(
        "Existing target version and pending notes require review",
      );
    return original; // Existing version-specific notes are authoritative.
  }
  for (const [category, lines] of generated) {
    if (!pending.has(category)) pending.set(category, []);
    pending.get(category)!.push(...lines);
  }
  const body = categories
    .filter((category) => pending.get(category)?.length)
    .map(
      (category) =>
        "### " +
        category +
        "\n\n" +
        [...new Set(pending.get(category))].join("\n"),
    )
    .join("\n\n");
  if (!body) throw new Error("No release notes");
  let output =
    original.slice(0, unreleased[0].start) +
    "## [Unreleased]\n\n## [" +
    version +
    "] - " +
    date +
    "\n\n" +
    body +
    "\n\n" +
    original.slice(unreleased[0].end);
  if (links) {
    const { repository, tag, previousTag } = links;
    if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repository) || !tag)
      throw new Error("Invalid release link context");
    const unreleasedLink =
      "[Unreleased]: " +
      repository +
      "/compare/" +
      encodeURIComponent(tag) +
      "...HEAD";
    const versionLink =
      "[" +
      version +
      "]: " +
      repository +
      (previousTag
        ? "/compare/" +
          encodeURIComponent(previousTag) +
          "..." +
          encodeURIComponent(tag)
        : "/releases/tag/" + encodeURIComponent(tag));
    if (/^\[Unreleased\]:.*$/m.test(output))
      output = output.replace(/^\[Unreleased\]:.*$/m, unreleasedLink);
    else output = output.trimEnd() + "\n\n" + unreleasedLink + "\n";
    if (
      output.split("\n").some((line) => line.startsWith("[" + version + "]:"))
    )
      throw new Error("Existing target link requires review");
    output = output.trimEnd() + "\n" + versionLink + "\n";
  }
  return output;
}

// Extract the target entry only, excluding historical entries and link definitions.
/** Extract the selected release entry and structured notes. */
export function releaseChangelogEntry(markdown: string, version: string) {
  const target = sections(markdown).find(
    (entry) =>
      entry.heading === "[" + version + "]" ||
      entry.heading.startsWith("[" + version + "] - "),
  );
  if (!target) throw new Error("Missing finalized changelog entry: " + version);
  const body = target.body.replace(/^\[[^\]\n]+\]:[^\n]*$/gm, "").trim();
  const date =
    /^\[\S+\] - (\d{4}-\d{2}-\d{2})$/.exec(target.heading)?.[1] ?? null;
  const structured = Object.fromEntries(
    [...notes(body)].map(([category, lines]) => [
      category.toLowerCase(),
      lines.map((line) => line.slice(2)),
    ]),
  );
  return {
    date,
    markdown: "## " + target.heading + "\n\n" + body + "\n",
    changelog: structured,
  };
}
