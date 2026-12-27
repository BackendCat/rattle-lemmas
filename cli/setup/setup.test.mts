import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { tempDir } from '../testing.mts';
import { PROJECT_FILE } from './project.mts';
import { isProject, prepareGenerated } from './setup.mts';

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
