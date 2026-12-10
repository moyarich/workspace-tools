import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateCopyFilesOptions } from "../../src/copy-files-to-another-repository/index";

describe("copy repository options", () => {
  it("validates destination and source before a copy", () => {
    const source = mkdtempSync(join(tmpdir(), "copy-action-test-"));
    try {
      mkdirSync(join(source, "files"));
      const options = {
        sourceDirectory: source,
        sourceRepository: "moyarich/reusable-workflows-callers",
        sourceRef: "main",
        repository: "moyarich/console",
        branch: "main",
        token: "test",
        dryRun: true,
        message: "sync",
      };
      expect(() => validateCopyFilesOptions(options)).not.toThrow();
      expect(() =>
        validateCopyFilesOptions({
          ...options,
          deleteFiles: [".github/workflows/missing.yml"],
        }),
      ).not.toThrow();
      for (const path of ["../outside", "/absolute", ".git/config", "a/*"]) {
        expect(() =>
          validateCopyFilesOptions({ ...options, deleteFiles: [path] }),
        ).toThrow("Unsafe delete-files path");
      }
      expect(() =>
        validateCopyFilesOptions({ ...options, sourceRepository: "../../bad" }),
      ).toThrow("Invalid source repository");
      expect(() =>
        validateCopyFilesOptions({ ...options, sourceRef: "../../bad" }),
      ).toThrow("Invalid source ref");
      expect(() =>
        validateCopyFilesOptions({ ...options, repository: "../../bad" }),
      ).toThrow("Invalid repository");
      expect(() =>
        validateCopyFilesOptions({ ...options, branch: "../../main" }),
      ).toThrow("Invalid branch");
      expect(() => validateCopyFilesOptions({ ...options, token: "" })).toThrow(
        "token",
      );
    } finally {
      rmSync(source, { recursive: true, force: true });
    }
  });
});
