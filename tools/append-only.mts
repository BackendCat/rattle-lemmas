import { execFileSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRecords, writeRecords } from "./jsonl.mts";
import { root } from "./paths.mts";

export const git = (...args: string[]) => execFileSync("git", args,
  { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });

export function committed(file: string, revision = "HEAD") {
  return git("show", revision + ":" + file);
}

// Only the frozen pre-migration Git blobs are arrays or maps. Convert them
// with the same writer so field order and every proof digest are protected.
function snapshot(path: string, file: string, revision: string) {
  if (file.endsWith(".json")) {
    const old = JSON.parse(committed(file, revision));
    if (file === "data/queue.json") {
      if (!Array.isArray(old)) throw new Error("Expected a queue array");
      writeRecords(path, old);
    } else {
      if (!old || typeof old !== "object" || Array.isArray(old)) throw new Error("Expected a proof map");
      writeRecords(path, Object.entries(old).map(([fingerprint, proofs]) => ({ fingerprint, proofs })));
    }
    return;
  }
  // Git writes directly to disk. Neither snapshot needs a full text buffer.
  const fd = openSync(path, "wx");
  try {
    execFileSync("git", ["show", revision + ":" + file], { cwd: root, stdio: ["ignore", fd, "inherit"] });
  } finally {
    closeSync(fd);
  }
}

export function recordAdditions<T>(file: string, revision = "HEAD", baseline = file) {
  const dir = mkdtempSync(join(tmpdir(), "queue-base-"));
  const path = join(dir, "base.jsonl");
  const current = readRecords<T>(join(root, file), { unique: "fingerprint" });
  try {
    snapshot(path, baseline, revision);
    const rows: T[] = [];
    for (const { text } of readRecords(path)) {
      const next = current.next();
      if (next.done || next.value.text !== text) {
        throw new Error("Changed committed rows in " + file + " relative to " + revision + " at line " + (rows.length + 1));
      }
      rows.push(next.value.value);
    }
    const count = rows.length;
    for (const { value } of current) rows.push(value);
    return { rows, added: rows.length - count };
  } finally {
    current.return();
    rmSync(dir, { recursive: true, force: true });
  }
}

// Additional harvest witnesses remain a JSON array.
export function additions<T>(file: string, revision = "HEAD") {
  const before = committed(file, revision).trimEnd();
  const after = readFileSync(join(root, file), "utf8");
  const error = "Changed committed rows in " + file + " relative to " + revision;
  if (!before.endsWith("]") || !after.startsWith(before.slice(0, -1).trimEnd())) throw new Error(error);
  const rows = JSON.parse(after);
  const count = JSON.parse(before).length;
  if (!Array.isArray(rows) || rows.length < count) throw new Error(error);
  return { rows: rows as T[], added: rows.length - count };
}
