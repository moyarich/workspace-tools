/** Pure release-note extraction and content classification. */
export function draftChangelogSection(markdown: string, version: string) {
  if (!version) return "";
  const sections = new Map<string, string[]>();
  let current = "";
  for (const line of markdown.split("\n")) {
    if (/^##\s+/.test(line)) {
      const match = line
        .trim()
        .match(/^##\s+\[?([^\]\s]+)\]?(?:\s+-\s+.+)?\s*$/);
      current = match?.[1]?.toLowerCase() ?? "";
      if (current && !sections.has(current)) sections.set(current, []);
      continue;
    }
    if (
      current &&
      !/^\[(?:unreleased|v?\d+\.\d+\.\d+[^\]]*)\]:\s/i.test(line.trim())
    ) {
      sections.get(current)?.push(line);
    }
  }
  const exact = sections.get(version.toLowerCase());
  if (exact) return exact.join("\n").trim();
  const requested = version.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!requested) return "";
  const newerThan = (previous: string) => {
    const match = previous.match(/^(\d+)\.(\d+)\.(\d+)$/);
    if (!match) return false;
    for (let i = 1; i <= 3; i++) {
      const difference = Number(requested[i]) - Number(match[i]);
      if (difference) return difference > 0;
    }
    return false;
  };
  const versions = [...sections.keys()].filter((key) => key !== "unreleased");
  if (!versions.every(newerThan)) return "";
  return sections.get("unreleased")?.join("\n").trim() ?? "";
}
export function hasMeaningfulGeneratedBody(body: string) {
  return (
    body
      .replace(
        /^---\r?\n> \[!WARNING\]\r?\n> Release Drafter could not find a previous \*\*published release\*\* for \x60[^\r\n]+\x60\. This draft was created \*\*without a comparison baseline\*\*\.\r?\n\r?\n> \[!IMPORTANT\]\r?\n> Treat this draft as a manual starting point\.\r?\n> Review the proposed version, tag, and notes before publishing\.\r?\n\r?\nIf you did not expect this to happen, \[open an issue\]\(https:\/\/github\.com\/release-drafter\/release-drafter\/issues\/new\?template=previous-published-release-not-found\.yml\)\.\r?\n(?:[ \t]*\r?\n)*---[ \t]*$/gm,
        "",
      )
      .replace(
        /^<!-- release-draft-sync:candidate package=[^\r\n]+ -->[ \t]*$/gm,
        "",
      )
      .replace(
        /^## Install[ \t]*\r?\n(?:[ \t]*\r?\n)*\x60{3}sh\r?\nnpm install [^\r\n]+\r?\n\x60{3}[ \t]*$/gm,
        "",
      )
      .replace(/^[ \t]*[*-]\s*No changes\.?[ \t]*$/gim, "")
      .replace(
        /^[ \t]*#+[ \t]+(?:Changes|Release notes|What's Changed)[ \t]*$/gim,
        "",
      )
      .trim().length > 0
  );
}
