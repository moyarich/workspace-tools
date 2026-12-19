/** Extract only an explicit HTTP failure from GitHub CLI diagnostics. */
export function githubApiHttpStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object" || !("stderr" in error))
    return undefined;
  const stderr = String(error.stderr ?? "").trimEnd();
  const match = /^gh: [^\r\n]*\(HTTP ([45]\d{2})\)$/.exec(
    stderr.split(/\r?\n/).at(-1) ?? "",
  );
  return match ? Number(match[1]) : undefined;
}
