/**
 * Files with one JSON object per line: the areas of the index, and the queue and proofs of the
 * harvest. Readers name the damaged line, and writers replace a file only when it is complete.
 * @module
 */

import { isUtf8 } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { closeSync, openSync, readSync, renameSync, rmSync, writeFileSync } from 'node:fs';

const LF = 10;
const CR = 13;
const CHUNK_SIZE = 64 * 1024;

export class RecordError extends Error {
  /** The message without the path. */
  readonly detail: string;

  constructor(path: string, detail: string) {
    super(path + detail);
    this.detail = detail;
  }
}

interface ReadOptions {
  /** The number of records that the file must have. */
  readonly count?: number | undefined;

  /** A field that must be present and different in every record. */
  readonly unique?: string;
}

interface Row<T> {
  readonly value: T;

  /** The line as written. */
  readonly text: string;
}

export function records<T>(path: string, options?: ReadOptions): T[] {
  return Array.from(readRecords<T>(path, options), ({ value }) => value);
}

/** Reads one record at a time, so that a caller can stop early in a large file. */
export function* readRecords<T>(
  path: string,
  { count, unique }: ReadOptions = {},
): Generator<Row<T>, void> {
  const keys = new Set<string>();
  let line = 1;
  const problem = (message: string) => new RecordError(path, ` line ${line}: ${message}`);

  for (const bytes of readLines(path)) {
    if (bytes.at(-1) !== LF) {
      throw problem('Missing final LF');
    }
    if (!isUtf8(bytes) || bytes.includes(CR)) {
      throw problem('Expected UTF-8 with LF endings');
    }

    const text = bytes.toString('utf8', 0, bytes.length - 1);
    const value = parse(text);
    if (value === undefined) throw problem('Invalid JSON');
    if (!isObject(value)) throw problem('Expected an object');

    if (unique) {
      const key = value[unique];
      if (typeof key !== 'string' || !key) throw problem(`Missing ${unique}`);
      if (keys.has(key)) throw problem(`Duplicate ${unique} ${key}`);
      keys.add(key);
    }
    yield { value: value as T, text };
    line++;
  }

  const found = line - 1;
  if (count !== undefined && count !== found) {
    throw problem(`Expected ${count} records, found ${found}`);
  }
}

/** Returns `undefined` for a damaged line, which no valid JSON does. */
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Yields the lines with their LF, as bytes, because a character can straddle two chunks. The
 * bytes are only valid until the next line is requested.
 */
function* readLines(path: string): Generator<Buffer> {
  const buffer = Buffer.allocUnsafe(CHUNK_SIZE);
  const file = openSync(path, 'r');

  let unfinished = Buffer.alloc(0);
  try {
    for (let size = readSync(file, buffer); size > 0; size = readSync(file, buffer)) {
      const chunk = buffer.subarray(0, size);
      let start = 0;
      for (let end = chunk.indexOf(LF); end !== -1; end = chunk.indexOf(LF, start)) {
        const line = chunk.subarray(start, end + 1);
        yield unfinished.length > 0 ? Buffer.concat([unfinished, line]) : line;

        unfinished = Buffer.alloc(0);
        start = end + 1;
      }

      unfinished = Buffer.concat([unfinished, chunk.subarray(start)]);
    }
    if (unfinished.length > 0) {
      yield unfinished;
    }
  } finally {
    closeSync(file);
  }
}

interface WriteOptions {
  /** How many records at the start of the existing file stay as they are, byte for byte. */
  readonly keep?: number;
}

export function writeRecords(
  path: string,
  rows: Iterable<object>,
  { keep = 0 }: WriteOptions = {},
) {
  const temporary = `${path}.${randomUUID()}`;
  try {
    const file = openSync(temporary, 'wx');
    try {
      if (keep > 0) {
        copyRecords(path, file, keep);
      }
      for (const row of rows) {
        writeFileSync(file, `${JSON.stringify(row)}\n`);
      }
    } finally {
      closeSync(file);
    }
    renameSync(temporary, path);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
}

function copyRecords(path: string, file: number, count: number) {
  let copied = 0;
  for (const { text } of readRecords(path)) {
    writeFileSync(file, `${text}\n`);
    copied++;
    if (copied === count) return;
  }
  throw new Error(`Short record prefix in ${path}`);
}
