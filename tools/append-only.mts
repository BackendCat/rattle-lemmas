import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./paths.mts";

export const git = (...args: string[]) => execFileSync("git", args,
  { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });

export function committed(file: string, revision = "HEAD") {
  return git("show", revision + ":" + file);
}

export function additions<T>(file: string, revision = "HEAD") {
  const before = committed(file, revision);
  const length = JSON.parse(before).length;
  const after = readFileSync(join(root, file), "utf8");
  const rows: T[] = JSON.parse(after);
  if (!Array.isArray(rows) || rows.length < length ||
      !after.startsWith(before.slice(0, before.lastIndexOf("]")).trimEnd())) {
    throw new Error("Changed committed rows in " + file + " relative to " + revision);
  }
  return { rows, added: rows.length - length };
}
