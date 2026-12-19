import { describe, expect, test } from "vitest";
import { auditSource } from "../../src/check-jsdoc/check-jsdoc.ts";

describe("JSDoc source audit", () => {
  test("recognizes declarations, methods, callbacks and function types", () => {
    const report = auditSource(
      `
      /** Exported helper. */
      export function helper() {}
      /** Arrow helper. */
      const arrow = () => 1;
      class Example {
        /** Method. */
        run() {}
        /** Getter. */
        get value() { return 1; }
      }
      const values = [1].map(/** Double a value. */ (n) => n * 2);
      interface Options {
        /** Resolve an input. */
        resolve?: (value: string) => string;
      }
      /** Constructor signature. */
      type Factory = new () => Example;
    `,
      "example.ts",
    );
    expect(report.total).toBe(7);
    expect(report.missing).toEqual([]);
  });

  test("reports missing functions and ignores ordinary comments", () => {
    const report = auditSource(
      `
      // Not JSDoc.
      function missing() {}
      const value = [1].map((n) => n + 1);
      interface Options { run(): void }
    `,
      "example.ts",
    );
    expect(report.total).toBe(3);
    expect(report.documented).toBe(0);
    expect(report.missing.map((item) => item.name)).toEqual([
      "missing",
      "<anonymous>",
      "run",
    ]);
  });

  test("names undocumented interface callbacks through type annotations", () => {
    const report = auditSource(
      "interface Options { resolve?: (value: string) => string }",
      "example.ts",
    );
    expect(report.missing.map((item) => item.name)).toEqual(["resolve"]);
  });

  test("does not mistake generated code strings for functions", () => {
    expect(auditSource('const code = "() => 1";', "example.ts").total).toBe(0);
  });
  test("reports UTF-16 source locations and recognizes private methods", () => {
    const report = auditSource(
      'const emoji = "😀";\nclass Example { #run() {} }',
      "example.ts",
    );
    expect(report.total).toBe(1);
    expect(report.missing[0]).toMatchObject({ line: 2, column: 17 });
  });

  test("rejects invalid TypeScript instead of auditing a partial AST", () => {
    expect(() => auditSource("function (", "invalid.ts")).toThrow();
  });
});
