import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { readRecords, records, writeRecords } from './jsonl.mts';

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'records-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'rows.jsonl');
}

test('a record can span several chunks, including a split UTF-8 character', (t) => {
  const file = fixture(t);
  const text = `${'x'.repeat(65529)}\u2192\n${'x'.repeat(140000)}`;
  const rows = [
    { z: text, a: 1 },
    { z: 'last', a: 2 },
  ];
  writeRecords(file, rows);
  assert.equal(
    readFileSync(file, 'utf8'),
    `{"z":"${text.replace('\n', '\\n')}","a":1}\n{"z":"last","a":2}\n`,
  );
  assert.deepEqual(records(file, { count: 2 }), rows);
  assert.throws(
    () => records(file, { count: 3 }),
    /rows.jsonl line 3: Expected 3 records, found 2/,
  );
});

test('errors identify the damaged line and iteration can stop before it', (t) => {
  const file = fixture(t);
  for (const suffix of ['{\n', '\n', 'null\n', '[]\n', '{}\r\n', '{}', '{"a":"\xff"}\n']) {
    writeFileSync(file, `{}\n${suffix}`, 'latin1');
    for (const row of readRecords(file)) {
      assert.deepEqual(row.value, {});
      break;
    }
    assert.throws(() => records(file), /rows.jsonl line 2:/);
  }
});

test('a failed write leaves the previous file intact and no temporary file', (t) => {
  const file = fixture(t);
  writeRecords(file, [{ id: 1 }]);
  assert.throws(() => writeRecords(file, [], { keep: 2 }), /Short record prefix/);
  assert.throws(() => writeRecords(file, [{ id: 2 }, { id: 3n }]), /BigInt/);
  assert.deepEqual(records(file), [{ id: 1 }]);
  assert.deepEqual(readdirSync(join(file, '..')), ['rows.jsonl']);
  writeRecords(file, []);
  assert.deepEqual(records(file, { count: 0 }), []);
});
