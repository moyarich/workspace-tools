/** Require a nonempty GitHub Actions environment value. */
export function requireActionEnvironment(
  env: Record<string, string | undefined>,
  name: string,
): string {
  const value = env[name];
  if (!value || /[\r\n\0]/.test(value))
    throw Error("Missing or invalid action environment: " + name);
  return value;
}

/** Parse explicit action boolean flags without silent coercion. */
export function requireActionBoolean(
  value: string | undefined,
  name: string,
): boolean {
  if (value !== "true" && value !== "false")
    throw Error("Invalid action flag: " + name);
  return value === "true";
}

/** Read action inputs using either runner environment naming convention. */
export function readActionInput(
  name: string,
  required = false,
  env: Record<string, string | undefined> = process.env,
): string {
  const key = "INPUT_" + name.toUpperCase();
  const value = env[key] ?? env[key.replaceAll("-", "_")] ?? "";
  if (required && !value) throw Error("Missing required input: " + name);
  return value;
}
