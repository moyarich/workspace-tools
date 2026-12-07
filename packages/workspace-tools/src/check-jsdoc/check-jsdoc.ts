import { parse } from "@babel/parser";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve, relative, extname } from "node:path";

type AstNode = {
  type: string;
  start?: number | null;
  end?: number | null;
  loc?: { start: { line: number; column: number } } | null;
  [key: string]: unknown;
};

const functionTypes = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
  "ObjectMethod",
  "ClassMethod",
  "ClassPrivateMethod",
  "TSDeclareFunction",
  "TSDeclareMethod",
  "TSMethodSignature",
  "TSCallSignatureDeclaration",
  "TSConstructSignatureDeclaration",
  "TSFunctionType",
  "TSConstructorType",
]);

const wrappers = new Set([
  "VariableDeclarator",
  "VariableDeclaration",
  "ObjectProperty",
  "ClassProperty",
  "ClassPrivateProperty",
  "TSPropertySignature",
  "TSTypeAliasDeclaration",
  "ExportNamedDeclaration",
  "ExportDefaultDeclaration",
  "ReturnStatement",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAnnotation",
]);

const extensions = new Set([".ts", ".tsx", ".mts", ".cts"]);
const excluded = new Set([
  "node_modules",
  "dist",
  "build",
  "coverage",
  "fixtures",
  "tests",
  "__tests__",
  ".git",
]);

export interface MissingJsDoc {
  file: string;
  line: number;
  column: number;
  kind: string;
  name: string;
}

export interface JsDocReport {
  total: number;
  documented: number;
  missing: MissingJsDoc[];
}

/** Identify parser nodes while excluding scalar metadata and location objects. */
function isNode(value: unknown): value is AstNode {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as AstNode).type === "string"
  );
}

/** Find an authored name or a stable kind for an anonymous callback. */
function nameOf(node: AstNode, ancestors: AstNode[]): string {
  for (const candidate of [node, ...ancestors.slice().reverse()]) {
    if (candidate !== node && !wrappers.has(candidate.type)) break;
    const name = candidate.id ?? candidate.key;
    if (isNode(name) && typeof name.name === "string") return name.name;
    if (isNode(name) && typeof name.value === "string") return name.value;
  }
  return typeof node.kind === "string" ? node.kind : "<anonymous>";
}

/** Audit executable functions and TypeScript function signatures in one source file. */
export function auditSource(source: string, file: string): JsDocReport {
  const ast = parse(source, {
    sourceType: "unambiguous",
    plugins: extname(file) === ".tsx" ? ["typescript", "jsx"] : ["typescript"],
    sourceFilename: file,
  });
  const comments = (ast.comments ?? []).filter(
    /** Accept JSDoc block comments, not ordinary block or line comments. */
    (comment) =>
      comment.type === "CommentBlock" && comment.value.startsWith("*"),
  );
  const report: JsDocReport = { total: 0, documented: 0, missing: [] };

  /** Check for a JSDoc comment immediately before the node or its declaration wrapper. */
  function hasJsDoc(node: AstNode, ancestors: AstNode[]): boolean {
    const candidates = [node];
    let child = node;
    for (const parent of ancestors.slice().reverse()) {
      if (wrappers.has(parent.type)) {
        candidates.push(parent);
        child = parent;
        continue;
      }
      // A comment on a call or assignment can describe its first direct callback.
      if (
        parent.type === "CallExpression" ||
        parent.type === "OptionalCallExpression"
      ) {
        if (!Array.isArray(parent.arguments) || parent.arguments[0] !== child)
          break;
      } else if (parent.type === "AssignmentExpression") {
        if (parent.right !== child) break;
      } else if (parent.type === "ExpressionStatement") {
        if (parent.expression !== child) break;
      } else {
        break;
      }
      candidates.push(parent);
      child = parent;
    }
    return candidates.some(
      /** Require only whitespace between the comment and the declaration. */
      (candidate) =>
        candidate.start != null &&
        comments.some(
          /** Do not accept comments separated from the declaration by code. */
          (comment) =>
            comment.end != null &&
            comment.end <= candidate.start! &&
            !source.slice(comment.end, candidate.start!).trim(),
        ),
    );
  }

  /** Traverse AST children without revisiting attached comments or metadata. */
  function visit(node: AstNode, ancestors: AstNode[]): void {
    if (functionTypes.has(node.type)) {
      report.total++;
      if (hasJsDoc(node, ancestors)) {
        report.documented++;
      } else {
        report.missing.push({
          file,
          line: node.loc?.start.line ?? 1,
          column: (node.loc?.start.column ?? 0) + 1,
          kind: node.type,
          name: nameOf(node, ancestors),
        });
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (
        [
          "loc",
          "extra",
          "comments",
          "tokens",
          "errors",
          "leadingComments",
          "trailingComments",
          "innerComments",
        ].includes(key)
      )
        continue;
      if (isNode(value)) visit(value, [...ancestors, node]);
      else if (Array.isArray(value)) {
        for (const item of value)
          if (isNode(item)) visit(item, [...ancestors, node]);
      }
    }
  }

  visit(ast.program as unknown as AstNode, []);
  return report;
}

/** Discover authored TypeScript sources in deterministic order without following symlinks. */
function sourceFiles(path: string): string[] {
  if (statSync(path).isFile())
    return extensions.has(extname(path)) ? [path] : [];
  const files: string[] = [];
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    if (entry.isSymbolicLink() || excluded.has(entry.name)) continue;
    const filename = resolve(path, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(filename));
    else if (
      entry.isFile() &&
      extensions.has(extname(filename)) &&
      !/\.(?:test|spec)\.[cm]?tsx?$/.test(filename)
    )
      files.push(filename);
  }
  return files.sort();
}

/** Audit a source file or directory, aggregating counts and source locations. */
export function auditPath(path: string): JsDocReport {
  const files = sourceFiles(resolve(path));
  if (!files.length)
    throw new Error("No TypeScript source files found: " + path);
  const result: JsDocReport = { total: 0, documented: 0, missing: [] };
  for (const file of files) {
    const report = auditSource(
      readFileSync(file, "utf8"),
      relative(process.cwd(), file),
    );
    result.total += report.total;
    result.documented += report.documented;
    result.missing.push(...report.missing);
  }
  return result;
}
