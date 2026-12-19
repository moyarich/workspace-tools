import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { expect, test } from "vitest";

const root = fileURLToPath(new URL("../src/", import.meta.url));

function directories(directory: string): string[] {
  return [
    directory,
    ...readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .flatMap((entry) => directories(join(directory, entry.name))),
  ];
}

test("index modules contain only direct re-exports without aliases", () => {
  const violations: string[] = [];
  for (const directory of directories(root)) {
    if (!readdirSync(directory).includes("index.ts")) continue;
    const path = join(directory, "index.ts");
    const source = ts.createSourceFile(
      path,
      readFileSync(path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    for (const statement of source.statements) {
      if (
        !ts.isExportDeclaration(statement) ||
        !statement.moduleSpecifier ||
        (statement.exportClause &&
          (!ts.isNamedExports(statement.exportClause) ||
            statement.exportClause.elements.some(
              (element) => element.propertyName,
            )))
      ) {
        violations.push(
          relative(root, path) + ": " + statement.getText(source),
        );
      }
    }
  }
  expect(violations).toEqual([]);
});

test("feature barrels cover every non-bin sibling module and nested feature", () => {
  const missing: string[] = [];
  for (const directory of directories(root)) {
    const entries = readdirSync(directory, { withFileTypes: true });
    const modules = entries
      .filter(
        (entry) =>
          entry.isFile() &&
          entry.name.endsWith(".ts") &&
          entry.name !== "index.ts" &&
          !entry.name.endsWith("-bin.ts"),
      )
      .map((entry) => "./" + entry.name.replace(/\.ts$/, ".js"));
    for (const entry of entries) {
      if (
        entry.isDirectory() &&
        readdirSync(join(directory, entry.name)).includes("index.ts")
      )
        modules.push("./" + entry.name + "/index.js");
    }
    if (!modules.length) continue;
    const index = entries.find((entry) => entry.name === "index.ts");
    if (!index) {
      missing.push(relative(root, directory) + "/index.ts");
      continue;
    }
    const path = join(directory, index.name);
    const source = ts.createSourceFile(
      path,
      readFileSync(path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const exported = new Set(
      source.statements.flatMap((statement) =>
        ts.isExportDeclaration(statement) &&
        statement.moduleSpecifier &&
        ts.isStringLiteral(statement.moduleSpecifier)
          ? [statement.moduleSpecifier.text]
          : [],
      ),
    );
    for (const module of modules)
      if (!exported.has(module))
        missing.push(relative(root, path) + ": " + module);
  }
  expect(missing).toEqual([]);
});

function sourceProgram() {
  const configPath = join(root, "../tsconfig.modules.json");
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error)
    throw new Error(
      ts.flattenDiagnosticMessageText(config.error.messageText, "\n"),
    );
  const parsed = ts.parseJsonConfigFileContent(
    config.config,
    ts.sys,
    join(root, ".."),
  );
  return ts.createProgram(parsed.fileNames, {
    ...parsed.options,
    noEmit: true,
  });
}

test("barrels expose every exported symbol from their modules without collisions", () => {
  const program = sourceProgram();
  const checker = program.getTypeChecker();
  const violations: string[] = [];
  const canonical = (symbol: ts.Symbol): ts.Symbol =>
    symbol.flags & ts.SymbolFlags.Alias
      ? checker.getAliasedSymbol(symbol)
      : symbol;
  for (const source of program.getSourceFiles()) {
    if (
      !source.fileName.startsWith(root) ||
      !source.fileName.endsWith("/index.ts")
    )
      continue;
    const symbol = checker.getSymbolAtLocation(source);
    if (!symbol) continue;
    const actual = new Map(
      checker
        .getExportsOfModule(symbol)
        .map((item) => [item.name, canonical(item)]),
    );
    const expected = new Map<string, ts.Symbol>();
    for (const statement of source.statements) {
      if (!ts.isExportDeclaration(statement) || !statement.moduleSpecifier)
        continue;
      const target = checker.getSymbolAtLocation(statement.moduleSpecifier);
      if (!target) {
        violations.push(
          relative(root, source.fileName) +
            ": unresolved " +
            statement.moduleSpecifier.getText(),
        );
        continue;
      }
      for (const item of checker.getExportsOfModule(target)) {
        if (item.name === "default") continue;
        const original = canonical(item);
        if (expected.has(item.name) && expected.get(item.name) !== original)
          violations.push(
            relative(root, source.fileName) +
              ": conflicting export " +
              item.name,
          );
        expected.set(item.name, original);
        if (actual.get(item.name) !== original)
          violations.push(
            relative(root, source.fileName) +
              ": missing or ambiguous export " +
              item.name,
          );
      }
    }
  }
  expect(violations).toEqual([]);
}, 30000);

test("runtime module dependencies are acyclic", () => {
  const program = sourceProgram();
  const checker = program.getTypeChecker();
  const graph = new Map<string, Set<string>>();
  for (const source of program.getSourceFiles()) {
    if (!source.fileName.startsWith(root) || source.isDeclarationFile) continue;
    const edges = new Set<string>();
    graph.set(source.fileName, edges);
    function dynamicImports(node: ts.Node) {
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments.length &&
        ts.isStringLiteralLike(node.arguments[0])
      ) {
        const resolved = ts.resolveModuleName(
          node.arguments[0].text,
          source.fileName,
          program.getCompilerOptions(),
          ts.sys,
        ).resolvedModule;
        if (
          resolved?.resolvedFileName.startsWith(root) &&
          !resolved.resolvedFileName.endsWith(".d.ts")
        )
          edges.add(resolved.resolvedFileName);
      }
      ts.forEachChild(node, dynamicImports);
    }
    dynamicImports(source);
    for (const statement of source.statements) {
      if (
        !ts.isImportDeclaration(statement) &&
        !ts.isExportDeclaration(statement)
      )
        continue;
      if (!statement.moduleSpecifier) continue;
      if (ts.isImportDeclaration(statement)) {
        const clause = statement.importClause;
        if (clause?.isTypeOnly) continue;
        if (
          clause &&
          !clause.name &&
          clause.namedBindings &&
          ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.length > 0 &&
          clause.namedBindings.elements.every((item) => item.isTypeOnly)
        )
          continue;
      } else {
        if (statement.isTypeOnly) continue;
        if (
          statement.exportClause &&
          ts.isNamedExports(statement.exportClause) &&
          statement.exportClause.elements.length > 0 &&
          statement.exportClause.elements.every((item) => item.isTypeOnly)
        )
          continue;
      }
      const target = checker.getSymbolAtLocation(statement.moduleSpecifier);
      for (const declaration of target?.declarations ?? []) {
        const path = declaration.getSourceFile().fileName;
        if (path.startsWith(root) && !path.endsWith(".d.ts")) edges.add(path);
      }
    }
  }
  const active = new Set<string>();
  const complete = new Set<string>();
  const stack: string[] = [];
  const cycles: string[] = [];
  function visit(path: string) {
    if (active.has(path)) {
      cycles.push(
        [...stack.slice(stack.indexOf(path)), path]
          .map((item) => relative(root, item))
          .join(" -> "),
      );
      return;
    }
    if (complete.has(path)) return;
    active.add(path);
    stack.push(path);
    for (const dependency of graph.get(path) ?? []) visit(dependency);
    stack.pop();
    active.delete(path);
    complete.add(path);
  }
  for (const path of graph.keys()) visit(path);
  expect(cycles).toEqual([]);
}, 30000);

test("package executables delegate exclusively to an imported command factory", () => {
  const violations: string[] = [];
  const names: string[] = [];
  for (const directory of directories(root)) {
    for (const name of readdirSync(directory).filter((name) =>
      name.endsWith("-bin.ts"),
    )) {
      names.push(name.slice(0, -7));
      const path = join(directory, name);
      const source = ts.createSourceFile(
        path,
        readFileSync(path, "utf8"),
        ts.ScriptTarget.Latest,
        true,
      );
      const [importNode, invocation, ...extra] = source.statements;
      const bindings =
        importNode && ts.isImportDeclaration(importNode)
          ? importNode.importClause?.namedBindings
          : undefined;
      const factory =
        bindings &&
        ts.isNamedImports(bindings) &&
        bindings.elements.length === 1 &&
        !bindings.elements[0].propertyName
          ? bindings.elements[0].name.text
          : undefined;
      const expression =
        invocation &&
        ts.isExpressionStatement(invocation) &&
        ts.isAwaitExpression(invocation.expression)
          ? invocation.expression.expression
          : undefined;
      if (
        !factory ||
        !/^create\w+Command$/.test(factory) ||
        !expression ||
        !ts.isCallExpression(expression) ||
        expression.arguments.length !== 0 ||
        !ts.isPropertyAccessExpression(expression.expression) ||
        expression.expression.name.text !== "parseAsync" ||
        !ts.isCallExpression(expression.expression.expression) ||
        expression.expression.expression.arguments.length !== 0 ||
        !ts.isIdentifier(expression.expression.expression.expression) ||
        expression.expression.expression.expression.text !== factory ||
        extra.length
      ) {
        violations.push(relative(root, path));
      }
    }
  }
  const pkg = JSON.parse(readFileSync(join(root, "../package.json"), "utf8"));
  expect(names.sort()).toEqual(Object.keys(pkg.bin).sort());
  expect(violations).toEqual([]);
});

test("root CLI contains only command factory composition", () => {
  const path = join(root, "bin/cli-entries.ts");
  const source = ts.createSourceFile(
    path,
    readFileSync(path, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const imported = new Set<string>();
  const declarations = source.statements.filter(
    (statement) => !ts.isImportDeclaration(statement),
  );
  expect(declarations).toHaveLength(1);
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const bindings = statement.importClause?.namedBindings;
    expect(bindings && ts.isNamedImports(bindings)).toBe(true);
    if (bindings && ts.isNamedImports(bindings)) {
      for (const element of bindings.elements) {
        expect(element.propertyName).toBeUndefined();
        expect(element.name.text).toMatch(/^(Command|create\w+Command)$/);
        imported.add(element.name.text);
      }
    }
  }
  const declaration = declarations[0];
  if (!ts.isFunctionDeclaration(declaration) || !declaration.body)
    throw new Error("Expected a single root command factory");
  expect(declaration.name?.text).toBe("createRootCliCommand");
  const [initialization, ...remaining] = declaration.body.statements;
  expect(initialization.getText(source)).toMatch(
    /^const program = new Command\(\)\s*\.name\("workspace-tools"\)\s*\.description\("[^"]+"\);$/,
  );
  const final = remaining.pop();
  expect(final?.getText(source)).toBe("return program;");
  const registered = new Set<string>();
  for (const statement of remaining) {
    const match = /^program\.addCommand\((create\w+Command)\(\)\);$/.exec(
      statement.getText(source),
    );
    expect(match, statement.getText(source)).not.toBeNull();
    if (!match) continue;
    expect(imported.has(match[1])).toBe(true);
    expect(registered.has(match[1])).toBe(false);
    registered.add(match[1]);
  }
  expect([...registered].sort()).toEqual(
    [...imported].filter((name) => name !== "Command").sort(),
  );
});

test("importable CLI factories do not provide redundant invocation helpers", () => {
  const violations: string[] = [];
  for (const directory of directories(root)) {
    for (const name of readdirSync(directory).filter((name) =>
      /-(cli|command)\.ts$/.test(name),
    )) {
      const path = join(directory, name);
      const source = ts.createSourceFile(
        path,
        readFileSync(path, "utf8"),
        ts.ScriptTarget.Latest,
        true,
      );
      for (const statement of source.statements) {
        if (
          !ts.isFunctionDeclaration(statement) ||
          !statement.body ||
          !statement.name
        )
          continue;
        if (
          !statement.modifiers?.some(
            (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
          )
        )
          continue;
        if (statement.body.statements.length !== 1) continue;
        const item = statement.body.statements[0];
        if (!ts.isExpressionStatement(item)) continue;
        const expression = ts.isAwaitExpression(item.expression)
          ? item.expression.expression
          : item.expression;
        if (
          !ts.isCallExpression(expression) ||
          !ts.isPropertyAccessExpression(expression.expression)
        )
          continue;
        if (
          ["parse", "parseAsync"].includes(expression.expression.name.text) &&
          ts.isCallExpression(expression.expression.expression) &&
          ts.isIdentifier(expression.expression.expression.expression) &&
          /^create\w+(Command|Program)$/.test(
            expression.expression.expression.expression.text,
          )
        )
          violations.push(relative(root, path) + ": " + statement.name.text);
      }
    }
  }
  expect(violations).toEqual([]);
});
