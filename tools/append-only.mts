import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { root } from "./paths.mts";

export const git = (...args: string[]) => execFileSync("git", args,
  { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });

export function committed(file: string, revision = "HEAD") {
  return git("show", revision + ":" + file);
}

function prefix(file: string, revision: string, closing: "]" | "}") {
  const before = committed(file, revision).trimEnd();
  const after = readFileSync(join(root, file), "utf8");
  const error = "Changed committed rows in " + file + " relative to " + revision;
  if (!before.endsWith(closing) || !after.startsWith(before.slice(0, -1).trimEnd())) throw new Error(error);
  return { before: JSON.parse(before), after: JSON.parse(after), error };
}

export function additions<T>(file: string, revision = "HEAD") {
  const { before, after, error } = prefix(file, revision, "]");
  if (!Array.isArray(after) || after.length < before.length) throw new Error(error);
  return { rows: after as T[], added: after.length - before.length };
}

export function checkEntries(file: string, revision: string) {
  const { before, after, error } = prefix(file, revision, "}");
  // An appended duplicate JSON key can override an entry without changing its bytes.
  for (const [key, value] of Object.entries(before)) {
    if (!isDeepStrictEqual(value, after[key])) throw new Error(error);
  }
}
