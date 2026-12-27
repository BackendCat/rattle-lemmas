import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkSourceTree } from './shipped.mts';

test('the package has exactly the same source files and bytes', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'shipped-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const installed = join(root, 'package');
  const file = 'src/Inner/Example.antt';
  for (const directory of [root, installed]) {
    mkdirSync(join(directory, 'src/Inner'), { recursive: true });
    writeFileSync(join(directory, file), '-- original\n');
  }
  checkSourceTree(root, installed, 'src');
  const copy = join(installed, file);
  writeFileSync(copy, '-- different\n');
  assert.throws(() => checkSourceTree(root, installed, 'src'));
  rmSync(copy);
  assert.throws(() => checkSourceTree(root, installed, 'src'));
  writeFileSync(copy, '-- original\n');
  const extra = join(installed, 'src/Extra.antt');
  writeFileSync(extra, '-- extra\n');
  assert.throws(() => checkSourceTree(root, installed, 'src'), /Extra\.antt/);
  rmSync(extra);
  symlinkSync(copy, extra);
  assert.throws(() => checkSourceTree(root, installed, 'src'), /Extra\.antt/);
});
