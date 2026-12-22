import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import test, { type TestContext } from 'node:test';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { CHECKOUT, UPSTREAM } from '../../cli/paths.mts';
import { extractCore, VENDOR_DIRECTORY, verifyVendor } from '../../cli/setup/core.mts';
import { prepareSpecs } from '../../cli/setup/specs.mts';
import { createShow } from '../../cli/show/show.mts';
import { ANTT } from './antt.mts';
import { Check, record } from './results.mts';

test('vendored files and SeekFrom constructors match the pinned sources', (t) => {
  const vendored = extractCore(CHECKOUT);
  verifyVendor(VENDOR_DIRECTORY, vendored);

  const specs = join(scratch(t), 'specs');
  prepareSpecs(specs, CHECKOUT);
  const generated = readFileSync(join(specs, 'src/std/types.antt'), 'utf8');
  const constructors = [...generated.matchAll(/^ {2}(\w+) : (\S+) \u2192 io-seek-SeekFrom$/gm)].map(
    ([, name, type]) => [name, type],
  );
  const expected = pinnedConstructors();
  assert.deepEqual(constructors, expected);

  const total = vendored.size + expected.length;
  const passed = vendored.size + constructors.length;
  record(Check.SETUP, { total, passed });
});

test('the printed std project supports file and stream imports', (t) => {
  const cwd = scratch(t);
  symlinkSync(CHECKOUT, join(cwd, 'rattle'));
  const show = createShow(readIndex());
  const guides = ['Fs.did_open', 'InMemory.slice_copied', 'StreamsKnown.sent_keeps'].map(
    (id) => show(`Rattle.std.specs.Lemmas.${id}`)!,
  );
  const [{ project }] = guides;
  prepareSpecs(join(cwd, project.mounts.Rattle), CHECKOUT);

  const imports = guides.flatMap((guide) => guide.imports).join('\n');
  writeFileSync(join(cwd, 'antt-project.json'), JSON.stringify({ name: 'Consumer', ...project }));
  mkdirSync(join(cwd, 'src'));
  writeFileSync(join(cwd, 'src/Lib.antt'), `${imports}\n`);
  const check = spawnSync(ANTT, ['check', '--no-cache', 'src'], { cwd, encoding: 'utf8' });

  assert.equal(check.status, 0, check.stderr + check.stdout);
});

function scratch(t: TestContext): string {
  const directory = mkdtempSync(join(tmpdir(), 'std-consumer-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

/** The constructors of the Rattle enum, with the AnTT types of their fields. */
function pinnedConstructors(): string[][] {
  const seek = realpathSync(join(CHECKOUT, 'rattle/library/std/src/io/seek.rt'));
  const path = relative(realpathSync(CHECKOUT), seek);
  const source = execFileSync('git', ['show', `${UPSTREAM}:${path}`], {
    cwd: CHECKOUT,
    encoding: 'utf8',
  });
  const body = source.split('pub enum SeekFrom {')[1]?.split('}')[0];
  assert.ok(body, path);

  const constructors = [...body.matchAll(/(\w+)\(([ui]64)\)/g)];
  assert.ok(constructors.length);
  return constructors.map(([, name, type]) => [name, type === 'i64' ? '\u2124' : '\u2115']);
}
