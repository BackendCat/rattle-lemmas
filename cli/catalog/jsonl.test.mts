import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { tempDir } from '../testing.mts';
import { readRecords, records, writeRecords } from './jsonl.mts';

test('a record can span several chunks, including a split UTF-8 character', (t) => {
  const file = rowsFile(t);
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
  assert.deepEqual(records(file), rows);
});

test('a missing record is reported after the last line', (t) => {
  const file = rowsFile(t);
  writeRecords(file, [{ id: 1 }, { id: 2 }]);

  assert.equal(records(file, { count: 2 }).length, 2);
  assert.throws(
    () => records(file, { count: 3 }),
    /rows.jsonl line 3: Expected 3 records, found 2/,
  );
});

test('errors name the damaged line, and a reader can stop before it', (t) => {
  const file = rowsFile(t);
  for (const damaged of ['{\n', '\n', 'null\n', '[]\n', '{}\r\n', '{}', '{"a":"\xff"}\n']) {
    writeFileSync(file, `{}\n${damaged}`, 'latin1');

    const [first] = readRecords(file);
    assert.deepEqual(first.value, {});
    assert.throws(() => records(file), /rows.jsonl line 2:/);
  }
});

test('a failed write leaves the previous file intact and no temporary file', (t) => {
  const file = rowsFile(t);
  writeRecords(file, [{ id: 1 }]);

  assert.throws(() => writeRecords(file, [], { keep: 2 }), /Short record prefix/);
  assert.throws(() => writeRecords(file, [{ id: 2 }, { id: 3n }]), /BigInt/);

  assert.deepEqual(records(file), [{ id: 1 }]);
  assert.deepEqual(readdirSync(dirname(file)), ['rows.jsonl']);
});

test('an empty file has no records', (t) => {
  const file = rowsFile(t);
  writeRecords(file, []);

  assert.deepEqual(records(file, { count: 0 }), []);
});

function rowsFile(t: TestContext): string {
  return join(tempDir(t, 'records-'), 'rows.jsonl');
}
