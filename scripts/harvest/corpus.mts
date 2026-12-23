/**
 * Clones a repository, or reads a local clone, and extracts the proofs in its AnTT files
 * without running anything from it.
 * @module
 */

import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { commitSchema, validateRepo } from '../../cli/catalog/retirements.mts';
import { GIT_OUTPUT_LIMIT } from './append-only.mts';
import { type Candidate, extract, parseFile, SkipReason } from './candidates.mts';
import { github, ReadFailure } from './github.mts';
import { directoryLicences } from './licence.mts';

export interface SkippedFile {
  path: string;
  reason: SkipReason;
}

export interface Scan {
  commit: string | null;
  candidates: Candidate[];
  files: number;
  skipped: SkippedFile[];
}

interface TreeEntry {
  mode: string;
  id: string;
  size: number;
  path: string;
}

const MAX_SOURCE_BYTES = 4 << 20;
const MAX_LICENCE_BYTES = 100000;

const MINUTE = 60000;
const CLONE_RETRIES = 2;
const CLONE = ['clone', '--depth', '1', '--no-tags', '--no-checkout'];

const env = {
  PATH: process.env.PATH,
  GIT_TERMINAL_PROMPT: '0',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_LFS_SKIP_SMUDGE: '1',
};
/** Only the network step needs proxies. Keep tokens and Git overrides out of child processes. */
const proxies = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => /^(https?|all|no)_proxy$/i.test(key)),
);
const run = promisify(execFile);

export async function cloneAndScan(repo: string, pinnedBlobs: Set<string>): Promise<Scan> {
  const directory = mkdtempSync(join(tmpdir(), 'lemma-harvest-'));
  try {
    await shallowClone(repo, directory);
    const commit = git(directory, 'for-each-ref', '--format=%(objectname)', 'refs/heads')
      .toString()
      .trim();
    if (commit) return scanTree(directory, repo, commit, pinnedBlobs);

    // A clone without a branch is an empty repository only if GitHub lists no branch either.
    const response = await github(`repos/${repo}/branches?per_page=1`);
    const branches: unknown[] = await response.json();
    if (branches.length > 0) throw new ReadFailure('Missing default branch');
    return { commit: null, candidates: [], files: 0, skipped: [] };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function shallowClone(repo: string, directory: string) {
  const url = `https://github.com/${validateRepo(repo)}.git`;
  const args = ['-c', 'core.hooksPath=/dev/null', ...CLONE, url, directory];
  for (let attempt = 0; ; attempt++) {
    try {
      await run('git', args, { env: { ...env, ...proxies }, timeout: 5 * MINUTE });
      return;
    } catch {
      if (attempt === CLONE_RETRIES) {
        throw new ReadFailure(`Shallow clone failed for ${repo}`);
      }
      await sleep(MINUTE * (attempt + 1));
    }
  }
}

export function scanTree(
  directory: string,
  repo: string,
  revision: string,
  pinnedBlobs: Set<string>,
): Scan {
  if (!commitSchema.safeParse(revision).success) throw new Error('Invalid commit');

  // Older landscape samples may contain an abbreviated object name.
  const commit = git(directory, 'rev-parse', '--verify', `${revision}^{commit}`).toString().trim();
  const entries = listTree(directory, commit);
  const licenceFor = directoryLicences(entries, (entry) =>
    isRegularFile(entry) && entry.size < MAX_LICENCE_BYTES
      ? readBlob(directory, entry).toString()
      : '',
  );

  const scan: Scan = { commit, candidates: [], files: 0, skipped: [] };
  for (const entry of entries) {
    const { path } = entry;
    if (!path.endsWith('.antt') || pinnedBlobs.has(entry.id)) continue;
    scan.files++;

    if (!isRegularFile(entry)) {
      scan.skipped.push({ path, reason: SkipReason.SYMLINK });
      continue;
    }
    if (entry.size > MAX_SOURCE_BYTES) {
      scan.skipped.push({ path, reason: SkipReason.TOO_LARGE });
      continue;
    }

    const parsed = parseFile(readBlob(directory, entry));
    if (typeof parsed === 'string') {
      scan.skipped.push({ path, reason: parsed });
      continue;
    }
    const location = { repo, path, commit, licence: licenceFor(path) };
    scan.candidates.push(...extract(parsed, location));
  }

  return scan;
}

function listTree(directory: string, commit: string): TreeEntry[] {
  const listing = git(directory, 'ls-tree', '-rlz', commit).toString();
  return listing
    .split('\0')
    .filter(Boolean)
    .map((entry) => {
      const tab = entry.indexOf('\t');
      const [mode, , id, size] = entry.slice(0, tab).split(/\s+/);
      return { mode, id, size: Number(size), path: entry.slice(tab + 1) };
    });
}

function isRegularFile(entry: TreeEntry) {
  return entry.mode.startsWith('100');
}

function readBlob(directory: string, entry: TreeEntry) {
  return git(directory, 'cat-file', 'blob', entry.id);
}

function git(directory: string, ...args: string[]) {
  return execFileSync('git', args, { cwd: directory, env, maxBuffer: GIT_OUTPUT_LIMIT });
}
