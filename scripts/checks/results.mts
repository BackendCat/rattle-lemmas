import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Result {
  total: number;
  passed: number;
  note?: string;
}

// Each check owns one file in a fresh CI directory. Standalone checks
// enforce the same condition without leaving state for a later run.
export function record(key: string, { total, passed, note }: Result) {
  assert.ok(Number.isSafeInteger(total) && total > 0, `${key} has no coverage`);
  assert.equal(passed, total, `${key} passed ${passed}/${total}`);
  const directory = process.env.LEMMA_RESULTS;
  if (directory) {
    writeFileSync(join(directory, `${key}.json`), JSON.stringify({ total, passed, note }), {
      flag: 'wx',
    });
  }
}
