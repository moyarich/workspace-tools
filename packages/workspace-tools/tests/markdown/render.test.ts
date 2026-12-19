import { expect, test } from "vitest";
import {
  escapeMarkdownCell,
  renderMarkdownJson,
  renderMarkdownTable,
} from "../../src/markdown/render.js";

test("escapes dynamic Markdown syntax and keeps table values on one line", () => {
  expect(escapeMarkdownCell("a|b\n<script>")).toBe("a&#124;b &#60;script&#62;");
  expect(
    renderMarkdownTable(
      ["Field", "Value"],
      [
        ["tag", "a|b"],
        ["count", 2],
      ],
    ),
  ).toBe("| Field | Value |\n| --- | --- |\n| tag | a&#124;b |\n| count | 2 |");
  expect(() => renderMarkdownTable(["Field"], [["a", "b"]])).toThrow(
    "dimensions",
  );
});

test("renders JSON without exposing string content as Markdown", () => {
  expect(renderMarkdownJson({ text: "~~~\n# heading" })).toBe(
    '~~~json\n{\n  "text": "~~~\\n# heading"\n}\n~~~\n',
  );
});
