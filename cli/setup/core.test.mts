import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { tempDir } from '../testing.mts';
import { verifyVendor } from './core.mts';

test('the vendored tree must match the extracted bytes and paths', (t) => {
  const directory = tempDir(t, 'vendor-');
  const extracted = new Map([['core/Lib.antt', 'pub mod Numbers\n']]);
  const libFile = join(directory, 'core/Lib.antt');
  const extraFile = join(directory, 'extra');

  mkdirSync(join(directory, 'core'));
  assert.throws(() => verifyVendor(directory, extracted), /Missing.*Lib.antt/);

  writeFileSync(libFile, 'pub mod Numbers\r\n');
  assert.throws(() => verifyVendor(directory, extracted), /changed.*Lib.antt/);

  writeFileSync(libFile, 'pub mod Numbers\n');
  verifyVendor(directory, extracted);

  writeFileSync(extraFile, '');
  assert.throws(() => verifyVendor(directory, extracted), /Unexpected.*extra/);

  unlinkSync(extraFile);
  unlinkSync(libFile);
  symlinkSync('absent', libFile);
  assert.throws(() => verifyVendor(directory, extracted), /Unexpected.*Lib.antt/);

  unlinkSync(libFile);
  const copy = join(tempDir(t, 'copy-'), 'Lib.antt');
  writeFileSync(copy, 'pub mod Numbers\n');
  symlinkSync(copy, libFile);
  assert.throws(() => verifyVendor(directory, extracted), /Unexpected.*Lib.antt/);
});
