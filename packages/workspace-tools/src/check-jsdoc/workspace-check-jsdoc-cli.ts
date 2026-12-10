import { Command } from "commander";
import { auditPath } from "./check-jsdoc.ts";

/** Construct the workspace-check-jsdoc command without executing it. */
export function createWorkspaceCheckJsdocCommand(): Command {
  return new Command()
    .name("workspace-check-jsdoc")
    .description("Audit TypeScript functions and signatures for JSDoc.")
    .argument("[path]", "Source file or directory", "src")
    .option("-j, --json", "Output JSON")
    .option("--no-assert", "Report missing documentation without failing")
    .action(
      /** Report coverage and optionally enforce complete documentation. */ (
        path,
        options,
      ) => {
        const report = auditPath(path);
        const coverage = report.total
          ? (report.documented / report.total) * 100
          : 100;
        if (options.json) {
          console.log(JSON.stringify({ ...report, coverage }, null, 2));
        } else {
          for (const item of report.missing) {
            console.log(
              `${item.file}:${item.line}:${item.column}: missing JSDoc: ${item.name} (${item.kind})`,
            );
          }
          console.log(
            `JSDoc coverage: ${report.documented}/${report.total} (${coverage.toFixed(2)}%), ${report.missing.length} missing`,
          );
        }
        if (options.assert && report.missing.length) process.exitCode = 1;
      },
    );
}
