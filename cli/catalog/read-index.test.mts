import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { tempDir } from '../testing.mts';
import { readAreaCounts } from './read-index.mts';

test('damage to the area list cannot look like an empty search', (t) => {
  const path = join(tempDir(t, 'index-'), 'areas.json');
  for (const value of [null, {}, [], [1], { List: 0 }, { List: 1.5 }, { List: '1' }]) {
    writeFileSync(path, JSON.stringify(value));
    assert.throws(() => readAreaCounts(path), /areas.json.*Reinstall/);
  }
  writeFileSync(path, '{"List":1}');
  assert.deepEqual(readAreaCounts(path), { List: 1 });
});
