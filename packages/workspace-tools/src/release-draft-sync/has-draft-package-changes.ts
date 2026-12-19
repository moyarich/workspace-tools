import { createGitCommand } from "../git/command.js";

/** Determine whether a scoped package has release-relevant changes since its published tag. */
export function hasDraftPackageChanges(
  directory: string,
  tag: string,
  cwd = process.cwd(),
): boolean {
  const command = createGitCommand(cwd, false);
  const git = (...args: string[]) => command(args);
  const dir = directory.replace(/\/$/, "");
  const files = git(
    "diff",
    "--no-renames",
    "--name-only",
    "-z",
    tag,
    "HEAD",
    "--",
    dir,
  )
    .split("\0")
    .filter(Boolean);
  return files.some((file) => {
    const local = file.slice(dir.length + 1);
    if (local === "package.json") {
      const before = JSON.parse(git("show", tag + ":" + file));
      const after = JSON.parse(git("show", "HEAD:" + file));
      const normalize = (value: unknown): unknown => {
        if (Array.isArray(value)) return value.map(normalize);
        if (value && typeof value === "object")
          return Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((key) => [
                key,
                normalize((value as Record<string, unknown>)[key]),
              ]),
          );
        return value;
      };
      for (const key of ["version", "devDependencies"]) {
        delete before[key];
        delete after[key];
      }
      // npm treats an omitted private flag as false. Making the
      // default explicit does not change the published package.
      if (before.private === false) delete before.private;
      if (after.private === false) delete after.private;
      return (
        JSON.stringify(normalize(before)) !== JSON.stringify(normalize(after))
      );
    }
    if (/^(?:CHANGELOG\.md|package-lock\.json)$/i.test(local)) return false;
    if (
      /(?:^|\/)(?:tests?|__tests__|__mocks__|__snapshots__)(?:\/|$)/.test(local)
    )
      return false;
    if (/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(local)) return false;
    return true;
  });
}
