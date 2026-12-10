import { appendFileSync } from "node:fs";

/** Append an optional runner summary without requiring a runner outside CI. */
export function appendActionSummary(
  summary: string,
  env: Record<string, string | undefined> = process.env,
): void {
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, summary);
}
