import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { tempDir } from '../testing.mts';
import { GENERATED_PATH, NATIVE_PATH, PROJECT_FILE, STD_PATH } from './project.mts';
import { isProject, prepareGenerated } from './setup.mts';
import { prepareSpecs } from './specs.mts';

test('generated projects sharing one installation keep their own core and checkout', (t) => {
  const cache = tempDir(t, 'generated-');
  const first = join(cache, 'one');
  const second = join(cache, 'two');
  const checkout = join(cache, 'rattle');
  const other = join(cache, 'other');
  const one = prepareGenerated(first, cache, checkout);
  const two = prepareGenerated(second, cache, checkout);
  const three = prepareGenerated(first, cache, other);
  assert.notEqual(one, two);
  assert.notEqual(one, three);
  for (const [directory, core, root] of [
    [one, first, checkout],
    [two, second, checkout],
    [three, first, other],
  ]) {
    const text = readFileSync(join(cache, directory, PROJECT_FILE), 'utf8');
    assert.deepEqual(JSON.parse(text).mounts, {
      std: join(root, STD_PATH),
      native: join(root, NATIVE_PATH),
      'Rattle.core.specs': core,
      RattleGenerated: join(root, GENERATED_PATH),
    });
  }
  assert.equal(prepareGenerated(first, cache, checkout), one);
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
