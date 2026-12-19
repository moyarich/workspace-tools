import { appendFileSync } from "node:fs";

/** Serialize single-line action outputs, rejecting injected records. */
export function serializeActionOutputs(
  outputs: Record<string, string>,
): string {
  return Object.entries(outputs)
    .map(([key, value]) => {
      if (
        !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(key) ||
        typeof value !== "string" ||
        /[\r\n\0]/.test(value)
      )
        throw Error("Invalid action output: " + key);
      return key + "=" + value + "\n";
    })
    .join("");
}

/** Validate the complete output batch before appending it to the runner file. */
export function appendActionOutputs(
  path: string,
  outputs: Record<string, string>,
): void {
  appendFileSync(path, serializeActionOutputs(outputs));
}
