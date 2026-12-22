import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Kind } from '../../cli/catalog/card.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { RENAMES } from '../../cli/catalog/renames.mts';
import { CHECKOUT, ROOT, readJson } from '../../cli/paths.mts';
import { createPlanner } from '../../cli/query/plan.mts';
import { createSearch } from '../../cli/search/search.mts';
import { createShow } from '../../cli/show/show.mts';
import { checkLibrary } from '../checks/antt.mts';
import { slug, writeSite } from '../index/site.mts';
import { checkRenames, compare, surface, writeRenames } from './public.mts';

test('an old import, implicit argument, hint, ruleset, search and address survive a rename', (t) => {
  const saved = RENAMES.splice(0);
  t.after(() => RENAMES.splice(0, RENAMES.length, ...saved));
  const dir = mkdtempSync(join(tmpdir(), 'rename-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (file: string, text: string) => writeFileSync(join(dir, file), text);
  const card = readIndex().find((c) => c.kind === Kind.RATTLE_LEMMAS && c.family === 'family.51');
  assert.ok(card?.kind === Kind.RATTLE_LEMMAS);
  const old = 'rattle_lemmas.Former.earlier';
  mkdirSync(join(dir, 'src'));
  const file = `src/${card.area}.antt`;
  copyFileSync(join(ROOT, file), join(dir, file));
  const std = join(CHECKOUT, 'antt/lib');
  const project = {
    name: 'rattle_lemmas',
    mounts: { std, native: join(std, 'native') },
    'native-extensions': ['nat'],
  };
  write('antt-project.json', JSON.stringify(project));
  write('src/Lib.antt', `pub mod Former\npub mod ${card.area}\n`);
  write('src/Former.antt', '');
  const before = surface([{ ...card, id: old, name: 'earlier' }], dir);
  RENAMES.push({ old, new: card.id, version: '0.2.0' });
  writeRenames(dir);
  const after = surface([card], dir);
  compare(before, after, '0.2.0');
  assert.throws(() => compare(before, { ...after, lemmas: { [old]: 'changed' } }, '0.2.0'));
  assert.throws(() =>
    compare(before, { ...after, json: { ...after.json, 'show.name': 'number' } }, '0.2.0'),
  );
  mkdirSync(join(dir, 'consumer/src'), { recursive: true });
  write(
    'consumer/antt-project.json',
    JSON.stringify({
      ...project,
      name: 'Consumer',
      mounts: { ...project.mounts, rattle_lemmas: dir },
    }),
  );
  write(
    'consumer/src/Lib.antt',
    [
      'from rattle_lemmas.Former use earlier',
      'from Prim.Native.Nat use ℕ, ◌+◌',
      'from native.List use drop, take',
      'from std.List use List',
      'from std.Path use ◌≡◌',
      'ruleset hints = (earlier)',
      ...['earlier a b xs', 'grind earlier', 'grind hints'].map(
        (proof, i) => `pub p${i} : ${card.statement}\np${i} a b xs = ${proof}`,
      ),
      '',
    ].join('\n'),
  );
  checkLibrary(join(dir, 'consumer'));
  const show = createShow([card]);
  const search = createSearch([card]);
  const plan = createPlanner([card]);
  for (const key of [old, 'earlier']) {
    const hit = search(plan(key)).results[0];
    assert.equal(hit.id, card.id);
    assert.equal(hit.renamedFrom, old);
    assert.equal(show(key)?.renamedFrom, old);
    assert.equal(show(key)?.id, card.id);
  }
  writeSite(dir, [card]);
  assert.deepEqual(readJson(join(dir, 'redirects.json')), { [slug(old)]: slug(card.id) });
  assert.deepEqual(readJson(join(dir, `api/v1/lemma/${slug(card.id)}.json`)), show(card.id));
  write('src/Former.antt', '');
  assert.throws(() => surface([card], dir), /antt check/);
  RENAMES.pop();
  assert.throws(() => compare(before, surface([card], dir), '0.2.0'), /Removed/);
  const retired = surface([card], dir);
  assert.throws(() => compare(after, retired, '0.2.1'), /Removed/);
  compare(after, retired, '0.3.0');
});

test('only a usable Powers re-export preserves the external import', (t) => {
  const saved = RENAMES.splice(0);
  t.after(() => RENAMES.splice(0, RENAMES.length, ...saved));
  const dir = mkdtempSync(join(tmpdir(), 'powers-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'src'));
  const std = join(CHECKOUT, 'antt/lib');
  writeFileSync(
    join(dir, 'antt-project.json'),
    JSON.stringify({
      name: 'rattle_lemmas',
      mounts: { std, native: join(std, 'native') },
      'native-extensions': ['nat'],
    }),
  );
  writeFileSync(join(dir, 'src/Lib.antt'), 'pub mod Powers\npub mod Exponent\n');
  writeFileSync(
    join(dir, 'src/Exponent.antt'),
    [
      'from Prim.Native.Nat use \u2115',
      'from std.Path use \u25cc\u2261\u25cc, refl',
      'pub exp256 : (n : \u2115) \u2192 n \u2261 n',
      'exp256 n = refl',
      '',
    ].join('\n'),
  );
  const path = join(dir, 'src/Powers.antt');
  const line = 'pub from rattle_lemmas.Exponent use exp256 as pow256';
  RENAMES.push({
    old: 'rattle_lemmas.Powers.pow256',
    new: 'rattle_lemmas.Exponent.exp256',
    version: '0.1.2',
  });
  writeFileSync(path, `{-\n${line}\n-}\n`);
  assert.throws(() => checkRenames(dir), /antt check/);
  writeRenames(dir);
  const active = `${line} -- explanation\n`;
  writeFileSync(path, active);
  checkRenames(dir);
  writeRenames(dir);
  assert.equal(readFileSync(path, 'utf8'), active);
});
