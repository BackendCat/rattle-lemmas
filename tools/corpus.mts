import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { promisify } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { extract, parseFile, type Candidate, type Skip } from "./candidates.mts";
import { github, validateRepo } from "./github.mts";
import { classify, licenceFile } from "./licence.mts";

const env = { PATH: process.env.PATH, GIT_TERMINAL_PROMPT: "0", GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: "/dev/null", GIT_LFS_SKIP_SMUDGE: "1" };
const run = promisify(execFile);

export async function cloneAndScan(repo: string, pinned: Set<string>): Promise<Scan> {
  const url = "https://github.com/" + validateRepo(repo) + ".git";
  const directory = mkdtempSync(join(tmpdir(), "lemma-harvest-"));
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        await run("git", ["-c", "core.hooksPath=/dev/null", "clone", "--depth", "1",
          "--no-tags", "--no-checkout", url, directory], { env, timeout: 300000 });
        break;
      } catch {
        if (attempt === 2) throw new Error("Shallow clone failed for " + repo);
        await sleep(60000 * (attempt + 1));
      }
    }
    const commit = execFileSync("git", ["for-each-ref", "--format=%(objectname)", "refs/heads"],
      { cwd: directory, env, encoding: "utf8" }).trim();
    if (commit) return scanTree(directory, repo, commit, pinned);
    const response = await github("repos/" + repo + "/branches?per_page=1");
    const branches: unknown[] = await response.json();
    if (branches.length) throw new Error("Missing default branch");
    return { commit: null, candidates: [], files: 0, skipped: [] };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

export interface Scan {
  commit: string | null;
  candidates: Candidate[];
  files: number;
  skipped: { path: string; reason: Skip }[];
}

export function scanTree(directory: string, repo: string, commit: string, upstream: Set<string>): Scan {
  if (!/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(commit)) throw new Error("Invalid commit");
  const git = (...args: string[]) => execFileSync("git", args, { cwd: directory, env, maxBuffer: 64 << 20 });
  // Older landscape samples may contain an abbreviated object name.
  commit = git("rev-parse", "--verify", commit + "^{commit}").toString().trim();
  const entries = git("ls-tree", "-rlz", commit).toString().split("\0").filter(Boolean).map(entry => {
    const tab = entry.indexOf("\t");
    const [mode, , id, size] = entry.slice(0, tab).split(/\s+/);
    return { mode, id, size: Number(size), path: entry.slice(tab + 1) };
  });
  const licences = new Map<string, string | null>();
  for (const entry of entries) {
    if (!licenceFile(posix.basename(entry.path))) continue;
    const folder = posix.dirname(entry.path);
    const text = entry.size < 100000 && entry.mode.startsWith("100") ? git("cat-file", "blob", entry.id).toString() : "";
    licences.set(folder, licences.has(folder) ? null : classify(text));
  }
  function licenceFor(path: string) {
    let folder = posix.dirname(path);
    while (folder !== "." && !licences.has(folder)) folder = posix.dirname(folder);
    return licences.get(folder) ?? null;
  }
  const scan: Scan = { commit, candidates: [], files: 0, skipped: [] };
  for (const { mode, path, id, size } of entries) {
    if (!path.endsWith(".antt") || upstream.has(id)) continue;
    scan.files++;
    const parsed = !mode.startsWith("100") ? "symlink" : size > 4 << 20 ? "too-large" :
      parseFile(git("cat-file", "blob", id));
    if (typeof parsed === "string") scan.skipped.push({ path, reason: parsed });
    else scan.candidates.push(...extract(parsed, { repo, path, commit, licence: licenceFor(path) }));
  }
  return scan;
}
