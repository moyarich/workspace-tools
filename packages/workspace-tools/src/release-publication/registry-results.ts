const statuses = [
  "success",
  "preview",
  "skipped",
  "staged",
  "blocked",
  "failed",
] as const;

type RegistryStatus = (typeof statuses)[number];

interface RegistryResult {
  registryAlias: string;
  status: RegistryStatus;
  reason?: string;
  evidence?: "identical" | "different" | "unverified";
  operation: "publish";
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Validate exact registry coverage and summarize selected publication attempts. */
export function aggregateRegistryResults(expected: unknown, results: unknown) {
  const invalid = () =>
    new Error(
      "Registry results contain missing, duplicate, unexpected or invalid records",
    );
  if (!Array.isArray(expected) || !expected.length || !Array.isArray(results))
    throw invalid();

  const aliases = new Set<string>();
  for (const target of expected) {
    if (
      !isRecord(target) ||
      typeof target.alias !== "string" ||
      !target.alias ||
      aliases.has(target.alias)
    )
      throw invalid();
    aliases.add(target.alias);
  }

  const registries: RegistryResult[] = [];
  const seen = new Set<string>();
  for (const row of results) {
    if (
      !isRecord(row) ||
      typeof row.registryAlias !== "string" ||
      !aliases.has(row.registryAlias) ||
      seen.has(row.registryAlias) ||
      row.operation !== "publish" ||
      !statuses.includes(row.status as RegistryStatus) ||
      (row.reason !== undefined && typeof row.reason !== "string") ||
      (row.evidence !== undefined &&
        (row.status !== "skipped" ||
          !["identical", "different", "unverified"].includes(
            row.evidence as string,
          )))
    )
      throw invalid();
    seen.add(row.registryAlias);
    registries.push(row as unknown as RegistryResult);
  }
  if (seen.size !== aliases.size) throw invalid();

  const has = (status: RegistryStatus) =>
    registries.some((row) => row.status === status);
  const status = has("failed")
    ? "failed"
    : has("blocked")
      ? "blocked"
      : has("staged")
        ? "staged"
        : registries.every((row) => row.status === "skipped")
          ? "skipped"
          : "success";

  return {
    operation: "publish" as const,
    registries,
    status,
    canPublish: !has("failed") && !has("blocked"),
    // Attempt completion is not proof of registry archive equivalence.
    fullyPublished: registries.every(
      (row) => row.status === "success" || row.status === "skipped",
    ),
    verifiedExistingAliases: registries
      .filter((row) => row.status === "skipped" && row.evidence === "identical")
      .map((row) => row.registryAlias),
    unverifiedExistingAliases: registries
      .filter((row) => row.status === "skipped" && row.evidence !== "identical")
      .map((row) => row.registryAlias),
  };
}
