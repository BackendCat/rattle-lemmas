import { isUtf8 } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { closeSync, openSync, readSync, renameSync, rmSync, writeFileSync } from 'node:fs';

export class RecordError extends Error {
  readonly detail: string;

  constructor(path: string, detail: string) {
    super(path + detail);
    this.detail = detail;
  }
}

interface Options {
  count?: number;
  unique?: string;
}

// Split on LF bytes so a UTF-8 code point can straddle two reads. Only an
// unfinished record needs to survive the next read into the shared buffer.
export function* readRecords<T>(path: string, { count, unique }: Options = {}) {
  const keys = new Set<string>();
  const buffer = Buffer.allocUnsafe(64 * 1024);
  const parts: Buffer[] = [];
  const fd = openSync(path, 'r');
  let line = 1;
  const error = (message: string) => new RecordError(path, ` line ${line}: ${message}`);
  try {
    for (;;) {
      const size = readSync(fd, buffer);
      if (!size) break;
      const chunk = buffer.subarray(0, size);
      let start = 0;
      for (;;) {
        const end = chunk.indexOf(10, start);
        if (end < 0) {
          if (start < size) parts.push(Buffer.from(chunk.subarray(start)));
          break;
        }
        const tail = chunk.subarray(start, end);
        const bytes = parts.length > 0 ? Buffer.concat([...parts, tail]) : tail;
        parts.length = 0;
        start = end + 1;
        if (!isUtf8(bytes) || bytes.includes(13)) throw error('Expected UTF-8 with LF endings');
        const text = bytes.toString();
        let value: Record<string, unknown>;
        try {
          value = JSON.parse(text);
        } catch {
          throw error('Invalid JSON');
        }
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          throw error('Expected an object');
        }
        if (unique) {
          const key = value[unique];
          if (typeof key !== 'string' || !key) throw error(`Missing ${unique}`);
          if (keys.has(key)) throw error(`Duplicate ${unique} ${key}`);
          keys.add(key);
        }
        yield { value: value as T, text };
        line++;
      }
    }
    if (parts.length > 0) throw error('Missing final LF');
    if (count !== undefined && count !== line - 1) {
      throw error(`Expected ${count} records, found ${line - 1}`);
    }
  } finally {
    closeSync(fd);
  }
}

export function records<T>(path: string, options?: Options): T[] {
  return Array.from(readRecords<T>(path, options), (row) => row.value);
}

export function writeRecords(path: string, rows: Iterable<object>, { keep = 0 } = {}) {
  const temporary = `${path}.${randomUUID()}`;
  const fd = openSync(temporary, 'wx');
  try {
    try {
      // Preserve the original spelling of committed lines, including escapes.
      if (keep) {
        for (const { text } of readRecords(path)) {
          writeFileSync(fd, `${text}\n`);
          if (--keep === 0) break;
        }
        if (keep) throw new Error(`Short record prefix in ${path}`);
      }
      for (const row of rows) writeFileSync(fd, `${JSON.stringify(row)}\n`);
    } finally {
      closeSync(fd);
    }
    renameSync(temporary, path);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
}
