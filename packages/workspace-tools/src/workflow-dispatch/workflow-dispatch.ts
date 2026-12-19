import { formatActionAnnotation } from "../github-actions/annotations.js";
import { createGitHubRestClient } from "../github-api/rest-client.js";
import type { DispatchWorkflowRun } from "./dispatch-rules.js";
import {
  assertRun,
  normalizeWorkflowInputs,
  parseRequiredWorkflows,
} from "./dispatch-rules.js";
type DispatchOptions = {
  repository: string;
  workflow: string;
  branch: string;
  sha: string;
  token: string;
  inputs?: Record<string, string>;
  timeoutSeconds?: number;
  pollSeconds?: number;
  request?: typeof fetch;
  pause?: (ms: number) => Promise<void>;
  root?: string;
};
import { appendActionOutputs } from "../github-actions/outputs.js";
import { appendActionSummary } from "../github-actions/summary.js";

const env = (name: string) => process.env[name] ?? "";
const apiRoot = "https://api.github.com";
const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function dispatchAndWait({
  repository,
  workflow,
  branch,
  sha,
  token,
  inputs = {},
  timeoutSeconds = 300,
  pollSeconds = 15,
  request = fetch,
  pause = sleep,
  root = env("GITHUB_API_URL") || apiRoot,
}: DispatchOptions) {
  const client = createGitHubRestClient({ root, repository, token, request });
  if (!/^[\w.-]+\.ya?ml$/.test(workflow))
    throw new Error("Invalid workflow filename");
  if (!/^[0-9a-f]{40}$/i.test(sha)) throw new Error("Invalid healed SHA");
  if (!branch) throw new Error("Missing branch");
  if (!(timeoutSeconds > 0 && pollSeconds > 0))
    throw new Error("Polling values must be positive");
  const dispatched = await client.post(
    `actions/workflows/${encodeURIComponent(workflow)}/dispatches`,
    { ref: branch, inputs, return_run_details: true },
  );
  if (!dispatched.ok)
    throw new Error(`Workflow dispatch failed: HTTP ${dispatched.status}`);
  let details: { workflow_run_id: number; html_url?: string };
  try {
    details = (await dispatched.json()) as {
      workflow_run_id: number;
      html_url?: string;
    };
  } catch {
    throw new Error("Dispatch API did not return run details");
  }
  const id = Number(details.workflow_run_id);
  if (!Number.isSafeInteger(id) || id <= 0)
    throw new Error(
      "Dispatch did not return workflow_run_id; cannot safely correlate run",
    );
  const deadline = Date.now() + timeoutSeconds * 1000;
  let failures = 0;
  while (true) {
    let run: DispatchWorkflowRun | undefined;
    try {
      const response = await client.get(`actions/runs/${id}`);
      if (!response.ok) throw new Error(`Run lookup HTTP ${response.status}`);
      run = (await response.json()) as DispatchWorkflowRun;
      failures = 0;
    } catch (error) {
      if (++failures >= 3) throw error;
    }
    if (run) assertRun(run, { id, sha, branch, workflow });
    if (run?.status === "completed") {
      if (run.conclusion !== "success")
        throw new Error(`Required workflow ${id} concluded ${run.conclusion}`);
      return {
        id,
        url: run.html_url || details.html_url || "",
        conclusion: run.conclusion,
      };
    }
    if (Date.now() >= deadline)
      throw new Error(
        `Required workflow ${id} timed out after ${timeoutSeconds}s`,
      );
    await pause(
      Math.min(pollSeconds * 1000, Math.max(0, deadline - Date.now())),
    );
  }
}

export async function dispatchRequiredWorkflows(
  options: Omit<DispatchOptions, "workflow"> & {
    required_workflows: string;
    workflow_inputs?: Record<string, Record<string, string>>;
  },
) {
  const names = parseRequiredWorkflows(options.required_workflows);
  const results: Array<{
    workflow: string;
    id: number;
    url: string;
    conclusion: string;
  }> = [];
  for (const workflow of names) {
    const result = await dispatchAndWait({
      ...options,
      workflow,
      inputs: options.workflow_inputs?.[workflow] ?? options.inputs ?? {},
    });
    results.push({ workflow, ...result });
  }
  return results;
}

export async function runWorkflowDispatchAction(): Promise<void> {
  try {
    const results = await dispatchRequiredWorkflows({
      repository: env("GITHUB_REPOSITORY"),
      required_workflows: env("REQUIRED_WORKFLOWS"),
      branch: env("DISPATCH_BRANCH"),
      sha: env("DISPATCH_SHA"),
      token: env("GH_TOKEN"),
      workflow_inputs: normalizeWorkflowInputs(
        env("WORKFLOW_INPUTS"),
        env("DISPATCH_SHA_INPUT"),
        env("DISPATCH_SHA"),
      ),
      timeoutSeconds: Number(env("DISPATCH_TIMEOUT") || 300),
      pollSeconds: Number(env("DISPATCH_POLL_INTERVAL") || 15),
    });
    if (env("GITHUB_OUTPUT"))
      appendActionOutputs(env("GITHUB_OUTPUT"), {
        "workflow-results": JSON.stringify(results),
      });
    if (env("GITHUB_STEP_SUMMARY"))
      appendActionSummary(
        "## Required workflow runs\n\n" +
          results
            .map((r) => `- [${r.workflow}](${r.url}): **${r.conclusion}**\n`)
            .join(""),
      );
  } catch (error) {
    console.error(formatActionAnnotation("error", error));
    process.exitCode = 1;
  }
}
