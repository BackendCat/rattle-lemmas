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
import test from 'node:test';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { CHECKOUT, UPSTREAM } from '../../cli/paths.mts';
import { extractCore, VENDOR_DIRECTORY, verifyVendor } from '../../cli/setup/core.mts';
import { prepareSpecs } from '../../cli/setup/specs.mts';
import { createShow } from '../../cli/show/show.mts';
import { record } from './results.mts';

test('the printed std project supports file and stream imports', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'std-consumer-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  symlinkSync(CHECKOUT, join(cwd, 'rattle'));
  const show = createShow(readIndex());
  const items = ['Fs.did_open', 'InMemory.slice_copied', 'StreamsKnown.sent_keeps'].map(
    (id) => show(`Rattle.std.specs.Lemmas.${id}`)!,
  );
  const { project } = items[0];
  const specs = join(cwd, project.mounts.Rattle);
  prepareSpecs(specs, CHECKOUT);

  const files = extractCore(CHECKOUT);
  verifyVendor(VENDOR_DIRECTORY, files);
  const path = relative(
    realpathSync(CHECKOUT),
    realpathSync(join(CHECKOUT, 'rattle/library/std/src/io/seek.rt')),
  );
  const source = execFileSync('git', ['show', `${UPSTREAM}:${path}`], {
    cwd: CHECKOUT,
    encoding: 'utf8',
  });
  const body = source.split('pub enum SeekFrom {')[1]?.split('}')[0];
  assert.ok(body, path);
  const expected = [...body.matchAll(/(\w+)\(([ui]64)\)/g)].map(([, name, type]) => [
    name,
    type === 'i64' ? '\u2124' : '\u2115',
  ]);
  assert.ok(expected.length);
  const generated = readFileSync(join(specs, 'src/std/types.antt'), 'utf8');
  const variants = [...generated.matchAll(/^ {2}(\w+) : (\S+) \u2192 io-seek-SeekFrom$/gm)].map(
    ([, name, type]) => [name, type],
  );
  assert.deepEqual(variants, expected);
  record('setup', { total: files.size + expected.length, passed: files.size + variants.length });

  writeFileSync(join(cwd, 'antt-project.json'), JSON.stringify({ name: 'Consumer', ...project }));
  mkdirSync(join(cwd, 'src'));
  writeFileSync(join(cwd, 'src/Lib.antt'), `${items.flatMap((item) => item.imports).join('\n')}\n`);
  const run = spawnSync(
    join(CHECKOUT, 'antt/target/release/antt'),
    ['check', '--no-cache', 'src'],
    { cwd, encoding: 'utf8' },
  );
  assert.equal(run.status, 0, run.stderr + run.stdout);
});
