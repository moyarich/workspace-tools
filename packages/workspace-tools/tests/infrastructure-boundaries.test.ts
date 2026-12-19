import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { expect, test } from "vitest";

const root = fileURLToPath(new URL("../src/", import.meta.url));

function sources(directory: string): ts.SourceFile[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return entry.name.endsWith(".ts")
      ? [
          ts.createSourceFile(
            path,
            readFileSync(path, "utf8"),
            ts.ScriptTarget.Latest,
            true,
          ),
        ]
      : [];
  });
}

function visitCalls(
  source: ts.SourceFile,
  inspect: (node: ts.CallExpression) => void,
) {
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) inspect(node);
    ts.forEachChild(node, visit);
  }
  visit(source);
}

test("release features delegate Git and GitHub execution to shared infrastructure", () => {
  const violations: string[] = [];
  const features = [
    "release-finalize",
    "release-identity",
    "release-publication",
  ];
  for (const feature of features) {
    for (const source of sources(join(root, feature))) {
      visitCalls(source, (node) => {
        const command = node.arguments[0];
        if (
          !command ||
          !ts.isStringLiteralLike(command) ||
          !["git", "gh"].includes(command.text)
        )
          return;
        const callee = node.expression.getText(source);
        // Injected restore-source commands are dependency seams, not process execution.
        if (
          feature === "release-identity" &&
          source.fileName.endsWith("/restore-source.ts") &&
          callee === "command"
        )
          return;
        // Registry discovery injects a command contract; production uses registry infrastructure.
        if (
          source.fileName.endsWith("/github-package-absence.ts") &&
          callee === "run" &&
          command.text === "gh"
        )
          return;
        // Restrict direct child-process calls and generic command dispatchers.
        if (
          /^(?:.*\.)?(?:execFileSync|execFile|spawnSync|spawn|run|command)$/.test(
            callee,
          )
        )
          violations.push(
            relative(root, source.fileName) + ": " + node.getText(source),
          );
      });
    }
  }
  expect(violations).toEqual([]);
});

test("shared infrastructure does not depend on release orchestration or CLI barrels", () => {
  const violations: string[] = [];
  for (const feature of ["git", "github-api", "github-actions", "markdown"]) {
    for (const source of sources(join(root, feature))) {
      for (const statement of source.statements) {
        if (
          !ts.isImportDeclaration(statement) &&
          !ts.isExportDeclaration(statement)
        )
          continue;
        const specifier = statement.moduleSpecifier;
        if (!specifier || !ts.isStringLiteralLike(specifier)) continue;
        const name = specifier.text;
        if (
          name.startsWith("../") &&
          !/^\.\.\/(git|github-api|github-actions|markdown)\//.test(name)
        )
          violations.push(relative(root, source.fileName) + ": " + name);
      }
    }
  }
  expect(violations).toEqual([]);
});

/** Collect static and literal dynamic dependencies, including type imports. */
function moduleDependencies(source: ts.SourceFile): string[] {
  const modules = new Set<string>();
  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const specifier = node.moduleSpecifier;
      if (specifier && ts.isStringLiteralLike(specifier))
        modules.add(specifier.text);
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      modules.add(node.argument.literal.text);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      const specifier = node.arguments[0];
      if (specifier && ts.isStringLiteralLike(specifier))
        modules.add(specifier.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return [...modules];
}

test("release domain modules do not depend on executable or CLI adapters", () => {
  const violations: string[] = [];
  for (const feature of [
    "release-finalize",
    "release-publication",
    "release-identity",
  ]) {
    for (const source of sources(join(root, feature))) {
      if (/(?:\/index|-(?:cli|bin|command))\.ts$/.test(source.fileName))
        continue;
      for (const name of moduleDependencies(source)) {
        if (
          name === "commander" ||
          /(?:^|\/)bin(?:\/|$)/.test(name) ||
          /-(?:cli|bin|command)\.[jt]s$/.test(name)
        ) {
          violations.push(relative(root, source.fileName) + ": " + name);
        }
      }
    }
  }
  expect(violations).toEqual([]);
});

test("shared infrastructure cannot import executable adapters even through dynamic imports", () => {
  const violations: string[] = [];
  for (const feature of ["git", "github-api", "github-actions", "markdown"]) {
    for (const source of sources(join(root, feature))) {
      for (const name of moduleDependencies(source)) {
        if (
          name === "commander" ||
          /(?:^|\/)bin(?:\/|$)/.test(name) ||
          /-(?:cli|bin|command)\.[jt]s$/.test(name) ||
          (name.startsWith("../") &&
            !/^\.\.\/(git|github-api|github-actions|markdown)\//.test(name))
        ) {
          violations.push(relative(root, source.fileName) + ": " + name);
        }
      }
    }
  }
  expect(violations).toEqual([]);
});

test("package-wide direct Git and GitHub subprocess execution is owned by infrastructure", () => {
  const violations: string[] = [];
  for (const source of sources(root)) {
    const path = relative(root, source.fileName);
    if (path === "git/command.ts" || path === "github-api/transport.ts")
      continue;
    visitCalls(source, (node) => {
      const executable = node.arguments[0];
      if (
        !executable ||
        !ts.isStringLiteralLike(executable) ||
        !["git", "gh"].includes(executable.text)
      )
        return;
      if (
        /(?:^|\.)(?:execFileSync|execFile|spawnSync|spawn)$/.test(
          node.expression.getText(source),
        )
      )
        violations.push(path + ": " + node.getText(source));
    });
  }
  expect(violations).toEqual([]);
});

test("only CLI adapters and composition modules import Commander", () => {
  const violations: string[] = [];
  for (const source of sources(root)) {
    const path = relative(root, source.fileName);
    if (
      /^(?:bin|cli)\//.test(path) ||
      /(?:^|\/)index\.ts$/.test(path) ||
      /-(?:cli|bin|command)\.ts$/.test(path)
    )
      continue;
    if (moduleDependencies(source).includes("commander")) violations.push(path);
  }
  expect(violations).toEqual([]);
});
