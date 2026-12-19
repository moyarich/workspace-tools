export type ActionAnnotationLevel = "notice" | "warning" | "error";

/** Escape workflow command data without allowing additional runner commands. */
export function formatActionAnnotation(
  level: ActionAnnotationLevel,
  message: unknown,
): string {
  if (!["notice", "warning", "error"].includes(level))
    throw Error("Invalid action annotation level");
  const text = message instanceof Error ? message.message : String(message);
  return (
    "::" +
    level +
    "::" +
    text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")
  );
}
