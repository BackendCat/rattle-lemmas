import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { verifyVendor } from './core.mts';

test('the vendored tree must match the extracted bytes and paths', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'vendor-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = new Map([['core/Lib.antt', 'pub mod Numbers\n']]);
  const path = join(dir, 'core/Lib.antt');
  mkdirSync(join(dir, 'core'));
  assert.throws(() => verifyVendor(dir, files), /Missing.*Lib.antt/);
  writeFileSync(path, 'pub mod Numbers\r\n');
  assert.throws(() => verifyVendor(dir, files), /changed.*Lib.antt/);
  writeFileSync(path, 'pub mod Numbers\n');
  verifyVendor(dir, files);
  writeFileSync(join(dir, 'extra'), '');
  assert.throws(() => verifyVendor(dir, files), /Unexpected.*extra/);
  unlinkSync(join(dir, 'extra'));
  unlinkSync(path);
  symlinkSync('absent', path);
  assert.throws(() => verifyVendor(dir, files), /Unexpected.*Lib.antt/);
});
