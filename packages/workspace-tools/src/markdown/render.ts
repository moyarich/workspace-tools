/** Escape untrusted dynamic values for plain Markdown table cells. */
export function escapeMarkdownCell(value: unknown): string {
  return String(value ?? "")
    .replace(/[\r\n]/g, " ")
    .replace(
      /[&<>|`*_[\]\\!~]/g,
      (character) => "&#" + character.charCodeAt(0) + ";",
    );
}

/** Render a plain Markdown table with escaped headings and values. */
export function renderMarkdownTable(
  headings: readonly string[],
  rows: readonly (readonly unknown[])[],
): string {
  if (!headings.length || rows.some((row) => row.length !== headings.length))
    throw Error("Invalid Markdown table dimensions");
  const row = (values: readonly unknown[]) =>
    "| " + values.map(escapeMarkdownCell).join(" | ") + " |";
  return [row(headings), row(headings.map(() => "---")), ...rows.map(row)].join(
    "\n",
  );
}

/** Render JSON in a fenced block; embedded string values cannot close the fence. */
export function renderMarkdownJson(value: unknown): string {
  const json = JSON.stringify(value, null, 2);
  if (json === undefined) throw Error("Expected a JSON value");
  return "~~~json\n" + json + "\n~~~\n";
}
