/**
 * Compares a data file with its committed version: earlier entries must stay as they are,
 * and only new ones may follow them.
 * @module
 */

import { execFileSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readRecords, writeRecords } from '../../cli/catalog/jsonl.mts';
import { ROOT } from '../../cli/paths.mts';

/** The array and the map that the first JSONL queue files replaced. */
export const LEGACY_QUEUE = 'data/queue.json';
export const LEGACY_PROOFS = 'data/queue-proofs.json';

export const GIT_OUTPUT_LIMIT = 64 << 20;

/**
 * Counts the records after the committed ones in a JSONL file.
 *
 * @param committedPath - where the revision has the file, if it has moved since.
 */
export function addedRecords(file: string, revision = 'HEAD', committedPath = file): number {
  const directory = mkdtempSync(join(tmpdir(), 'queue-base-'));
  const base = join(directory, 'base.jsonl');
  const current = readRecords(join(ROOT, file), { unique: 'fingerprint' });
  try {
    snapshot(base, committedPath, revision);

    let line = 0;
    for (const { text } of readRecords(base)) {
      line++;
      const next = current.next();
      if (next.done || next.value.text !== text) {
        throw new Error(
          `Changed committed rows in ${file} relative to ${revision} at line ${line}`,
        );
      }
    }

    let added = 0;
    while (!current.next().done) {
      added++;
    }
    return added;
  } finally {
    current.return();
    rmSync(directory, { recursive: true, force: true });
  }
}

/** Reads a file that holds one JSON array, and counts the items after the committed ones. */
export function addedItems<T>(file: string, revision = 'HEAD', committedPath = file) {
  const before = committed(committedPath, revision).trimEnd();
  const after = readFileSync(join(ROOT, file), 'utf8');
  const message = `Changed committed rows in ${file} relative to ${revision}`;
  if (!before.endsWith(']') || !after.startsWith(before.slice(0, -1).trimEnd())) {
    throw new Error(message);
  }

  const items = JSON.parse(after);
  const count = JSON.parse(before).length;
  if (!Array.isArray(items) || items.length < count) throw new Error(message);
  return { items: items as T[], added: items.length - count };
}

function snapshot(target: string, file: string, revision: string) {
  if (file.endsWith('.json')) {
    writeRecords(target, legacyRecords(file, revision));
    return;
  }

  // Git writes directly to disk. Neither snapshot needs a full text buffer.
  const fd = openSync(target, 'wx');
  try {
    execFileSync('git', ['show', `${revision}:${file}`], {
      cwd: ROOT,
      stdio: ['ignore', fd, 'inherit'],
    });
  } finally {
    closeSync(fd);
  }
}

/**
 * Only the frozen pre-migration Git blobs are arrays or maps. Convert them
 * with the same writer so field order and every proof digest are protected.
 */
function legacyRecords(file: string, revision: string): object[] {
  const old = JSON.parse(committed(file, revision));
  if (file === LEGACY_QUEUE) {
    if (!Array.isArray(old)) throw new Error('Expected a queue array');
    return old;
  }

  if (!old || typeof old !== 'object' || Array.isArray(old)) {
    throw new Error('Expected a proof map');
  }
  return Object.entries(old).map(([fingerprint, proofs]) => ({ fingerprint, proofs }));
}

export function committed(file: string, revision = 'HEAD'): string {
  return git('show', `${revision}:${file}`);
}

export function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: GIT_OUTPUT_LIMIT });
}
