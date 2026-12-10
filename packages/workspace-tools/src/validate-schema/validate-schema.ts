import Ajv2020 from "ajv/dist/2020.js";
import type { AnySchema, ErrorObject } from "ajv";

/** Serializable discriminated result of schema compilation and validation. */
export type SchemaValidationResult =
  | { valid: true; errors: [] }
  | { valid: false; error: string; errors: ErrorObject[] };

/**
 * Validate configuration against a JSON Schema using Ajv 2020.
 *
 * @param schema - JSON Schema to compile.
 * @param data - Value to validate; it is not modified.
 * @param label - Human-readable configuration name used in error messages.
 * @returns A valid result or a failure with a message and available Ajv errors.
 * Compilation failures are returned as invalid results rather than thrown.
 * @example
 * const result = validateSchema({ type: "string" }, "hello");
 * if (!result.valid) console.error(result.error);
 */
export const validateSchema = (
  schema: AnySchema,
  data: unknown,
  label = "configuration",
): SchemaValidationResult => {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  try {
    const validate = ajv.compile(schema);
    if (validate(data)) return { valid: true, errors: [] };
    return {
      valid: false,
      error: `Invalid ${label}: ${ajv.errorsText(validate.errors)}`,
      errors: validate.errors ?? [],
    };
  } catch (error) {
    return {
      valid: false,
      error: error instanceof Error ? error.message : String(error),
      errors: [],
    };
  }
};
