/** Commander-powered CLI command and feature implementation. @module */
import { Command, Option } from "commander";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";

import { chromePublish } from "./chrome-publish.js";
import { firefoxPublish } from "./firefox-publish.js";
import { validateBrowserManifest, type Store } from "./manifest.js";
import { packageExtension } from "./package-extension.js";

const STORES = ["chrome", "firefox", "all"] as const satisfies readonly Store[];

interface ValidateOptions {
  buildDirectory: string;
  registry: Store;
  firefoxAddonId: string;
}

interface PackageOptions {
  buildDirectory: string;
  output: string;
}

interface PublishChromeOptions {
  archive: string;
  publisherId: string;
  extensionId: string;
}

interface PublishFirefoxOptions {
  buildDirectory: string;
  outputDirectory: string;
}

/** Build the browser extension command tree without executing it. */
export function createBrowserCommand(): Command {
  const program = new Command()
    .name("browser")
    .description(
      "Validate, package and submit Chrome/Firefox browser extensions",
    );

  program
    .command("validate")
    .requiredOption("--build-directory <dir>", "built extension directory")
    .addOption(
      new Option("--registry <store>", STORES.join(" | "))
        .choices(STORES)
        .default("all" satisfies Store),
    )
    .option("--firefox-addon-id <id>", "Expected Gecko extension ID", "")
    .action((opts: ValidateOptions) => {
      const result = validateBrowserManifest(
        opts.buildDirectory,
        opts.registry,
        opts.firefoxAddonId,
      );
      if (process.env.GITHUB_OUTPUT) {
        appendFileSync(
          process.env.GITHUB_OUTPUT,
          `version=${result.version}\n`,
        );
      }
      console.log(
        JSON.stringify({ name: result.name, version: result.version }),
      );
    });

  program
    .command("package")
    .requiredOption("--build-directory <dir>", "built extension directory")
    .option("--output <zip>", "Archive destination", "extension.zip")
    .action((opts: PackageOptions) => {
      const output = packageExtension(opts.buildDirectory, opts.output);
      console.log(`Packaged ${output}`);
    });

  program
    .command("publish-chrome")
    .requiredOption("--archive <zip>", "extension archive to upload")
    .requiredOption("--publisher-id <id>", "Chrome Web Store publisher ID")
    .requiredOption("--extension-id <id>", "Chrome Web Store extension ID")
    .action(async (opts: PublishChromeOptions) => {
      await chromePublish(resolve(opts.archive), {
        publisher: opts.publisherId,
        extension: opts.extensionId,
      });
      console.log("Chrome Web Store publication submitted");
    });

  program
    .command("publish-firefox")
    .requiredOption("--build-directory <dir>", "built extension directory")
    .option(
      "--output-directory <dir>",
      "Signed artifact directory",
      "firefox-signed",
    )
    .action(async (opts: PublishFirefoxOptions) => {
      await firefoxPublish(opts.buildDirectory, opts.outputDirectory);
      console.log("Firefox Add-ons submission completed");
    });

  return program;
}
