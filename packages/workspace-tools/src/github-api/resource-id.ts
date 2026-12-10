/** Identify positive, safe integer GitHub resource IDs. */
export function isGitHubResourceId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** Parse canonical decimal IDs without accepting coercion or precision loss. */
export function parseGitHubResourceId(value: string | number): number {
  if (typeof value === "string" && !/^[1-9][0-9]*$/.test(value))
    throw Error("Invalid GitHub resource ID");
  const id = typeof value === "string" ? Number(value) : value;
  if (!isGitHubResourceId(id)) throw Error("Invalid GitHub resource ID");
  return id;
}
