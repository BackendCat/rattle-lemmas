import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { tempDir } from '../testing.mts';
import { PROJECT_FILE } from './project.mts';
import { isProject, prepareGenerated } from './setup.mts';
import { prepareSpecs } from './specs.mts';

test('generated projects sharing one installation keep their own core types', (t) => {
  const cache = tempDir(t, 'generated-');
  const first = join(cache, 'one');
  const second = join(cache, 'two');
  const one = prepareGenerated(first, cache);
  const two = prepareGenerated(second, cache);
  assert.notEqual(one, two);
  for (const [directory, core] of [
    [one, first],
    [two, second],
  ]) {
    const text = readFileSync(join(cache, directory, PROJECT_FILE), 'utf8');
    assert.equal(JSON.parse(text).mounts['Rattle.core.specs'], core);
  }
  assert.equal(prepareGenerated(first, cache), one);
});

test('setup refuses an incomplete project file', (t) => {
  const dir = tempDir(t, 'project-');
  const file = join(dir, PROJECT_FILE);
  assert.equal(isProject(dir), false);
  for (const text of ['', '{', 'null', '[]', 'true']) {
    writeFileSync(file, text);
    assert.equal(isProject(dir), false);
  }
  writeFileSync(file, '{"name":"Core","mounts":{}}');
  assert.equal(isProject(dir), true);
  mkdirSync(join(dir, 'sub', PROJECT_FILE), { recursive: true });
  assert.equal(isProject(join(dir, 'sub')), false);
});

test('an ordinary file next to the crates does not become a specs module', (t) => {
  const dir = tempDir(t, 'specs-');
  const library = join(dir, 'rattle/library');
  mkdirSync(join(library, 'std/specs'), { recursive: true });
  mkdirSync(join(library, 'std/src/io'), { recursive: true });
  writeFileSync(
    join(library, 'std/src/io/seek.rt'),
    'pub enum SeekFrom {\nStart(u64), End(i64), Current(i64),\n}',
  );
  writeFileSync(join(library, 'README.md'), '');
  mkdirSync(join(library, 'unrelated'));
  for (const name of ['generated', 'checker', 'floats', 'linux/descriptors', 'reordering']) {
    const path = join(dir, 'rattle/logic', name);
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, PROJECT_FILE), JSON.stringify({ name, mounts: {} }));
  }
  const specs = join(dir, 'specs');
  prepareSpecs(specs, dir);
  assert.equal(readFileSync(join(specs, 'src/Lib.antt'), 'utf8'), 'pub mod std\n');
});
