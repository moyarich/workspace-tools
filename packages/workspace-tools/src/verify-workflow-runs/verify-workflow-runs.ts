import { formatActionAnnotation } from "../github-actions/annotations.js";
import { createGitHubRestClient } from "../github-api/rest-client.js";
/** GitHub API and runner output adapter for workflow verification. */
import { appendActionOutputs } from "../github-actions/outputs.js";
import { appendActionSummary } from "../github-actions/summary.js";
import { basename } from "node:path";
import type { VerificationWorkflowRun } from "./select-run.js";
import { selectRun, validateRun } from "./select-run.js";

const SHA_PATTERN = /^[0-9a-f]{40}$/i;
const WORKFLOW_PATH_PATTERN = /^\.github\/workflows\/[A-Za-z0-9_.-]+\.ya?ml$/;
const PAGE_SIZE = 100;

export interface VerifyOptions {
  workflows: string[];
  repository: string;
  token: string;
  sha: string;
  branch: string;
  event: string;
  apiRoot: string;
  request?: typeof fetch;
}

export interface VerifiedRun {
  path: string;
  id: number;
  url: string;
  conclusion: string | null;
  head_sha: string;
  attempt: number;
}

export async function verify({
  workflows,
  repository,
  token,
  sha,
  branch,
  event,
  apiRoot,
  request = fetch,
}: VerifyOptions): Promise<VerifiedRun[]> {
  const client = createGitHubRestClient({
    root: apiRoot,
    repository,
    token,
    request,
  });
  if (!SHA_PATTERN.test(sha)) throw new Error("Invalid exact commit SHA");
  if (!branch) throw new Error("Branch is required");
  if (
    !workflows.length ||
    !workflows.every((w) => WORKFLOW_PATH_PATTERN.test(w))
  ) {
    throw new Error(
      "Required workflow paths must be .github/workflows/*.yml or *.yaml",
    );
  }

  const output: VerifiedRun[] = [];

  for (const path of workflows) {
    const runs: VerificationWorkflowRun[] = [];

    for (let page = 1; ; page++) {
      const response = await client.get(
        `actions/workflows/${basename(path)}/runs`,
        {
          event,
          head_sha: sha,
          per_page: String(PAGE_SIZE),
          page: String(page),
        },
      );
      if (!response.ok) {
        throw new Error(`GitHub API returned ${response.status} for ${path}`);
      }
      const { workflow_runs } = (await response.json()) as {
        workflow_runs?: VerificationWorkflowRun[];
      };
      if (!Array.isArray(workflow_runs))
        throw Error("Invalid workflow run inventory");
      runs.push(...workflow_runs);
      if (workflow_runs.length < PAGE_SIZE) break;
    }

    const run = validateRun(
      selectRun(runs, { path, sha, branch, event }),
      path,
    );
    output.push({
      path,
      id: run.id,
      url: run.html_url,
      conclusion: run.conclusion,
      head_sha: run.head_sha,
      attempt: run.run_attempt,
    });
  }

  return output;
}

export async function runVerifyWorkflowRunsAction(): Promise<void> {
  try {
    const env = process.env;
    const results = await verify({
      workflows: (env.VERIFY_WORKFLOWS ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      repository: (env.GITHUB_REPOSITORY ?? "").trim(),
      token: (env.GH_TOKEN ?? "").trim(),
      sha: (env.VERIFY_SHA ?? "").trim(),
      branch: (env.VERIFY_BRANCH ?? "").trim(),
      event: (env.VERIFY_EVENT ?? "").trim() || "pull_request",
      apiRoot: env.GITHUB_API_URL || "https://api.github.com",
    });

    if (env.GITHUB_OUTPUT) {
      appendActionOutputs(env.GITHUB_OUTPUT, {
        "result-json": JSON.stringify(results),
      });
    }
    if (env.GITHUB_STEP_SUMMARY) {
      const lines = results.map(
        (r) =>
          `- [${r.path}](${r.url}): **${r.conclusion}** on \`${r.head_sha}\`\n`,
      );
      appendActionSummary(
        `## Required workflow verification\n\n${lines.join("")}`,
        env,
      );
    }
  } catch (error) {
    console.error(formatActionAnnotation("error", error));
    process.exitCode = 1;
  }
}
