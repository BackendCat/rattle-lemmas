/**
 * Checks on scratch copies of the library that a renamed lemma keeps working for its users,
 * and that the contract refuses an alias removed too early. `npm run ci` runs it.
 * @module
 */

import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { Kind, type Registry } from '../../cli/catalog/card.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { RENAMES } from '../../cli/catalog/renames.mts';
import { ROOT, readJson } from '../../cli/paths.mts';
import { createPlanner } from '../../cli/query/plan.mts';
import { createSearch } from '../../cli/search/search.mts';
import { createShow } from '../../cli/show/show.mts';
import { tempDir } from '../../cli/testing.mts';
import { checkRenames, writeRenames } from '../library/reexports.mts';
import { checkLibrary, STANDARD_MOUNTS } from '../shared/antt.mts';
import { compare, surface } from './public.mts';
import { slug, writeSite } from './site.mts';

const NAT = 'ℕ'; // U+2115
const EQUALS = '◌≡◌'; // U+25CC around U+2261
const VERSION = '0.2.0';
const OLD_ID = 'rattle_lemmas.Former.earlier';

const PROJECT = {
  name: 'rattle_lemmas',
  mounts: STANDARD_MOUNTS,
  'native-extensions': ['nat'],
};

test('an old import, implicit argument, hint, ruleset, search and address survive a rename', (t) => {
  const directory = scratchLibrary(t, 'rename-');
  const card = libraryCard();
  const { before, after } = renameCard(directory, card);
  compare(before, after, VERSION);
  assert.throws(() => compare(before, { ...after, lemmas: { [OLD_ID]: 'changed' } }, VERSION));
  const json = { ...after.json, 'show.name': 'number' };
  assert.throws(() => compare(before, { ...after, json }, VERSION));

  const consumer = join(directory, 'consumer');
  mkdirSync(join(consumer, 'src'), { recursive: true });
  const mounts = { ...STANDARD_MOUNTS, rattle_lemmas: directory };
  write(consumer, 'antt-project.json', JSON.stringify({ ...PROJECT, name: 'Consumer', mounts }));

  const proofs = ['earlier a b xs', 'grind earlier', 'grind hints'];
  const source = [
    'from rattle_lemmas.Former use earlier',
    `from Prim.Native.Nat use ${NAT}, ◌+◌`,
    'from native.List use drop, take',
    'from std.List use List',
    `from std.Path use ${EQUALS}`,
    'ruleset hints = (earlier)',
    ...proofs.map((proof, i) => `pub p${i} : ${card.statement}\np${i} a b xs = ${proof}`),
    '',
  ];
  write(consumer, 'src/Lib.antt', source.join('\n'));
  checkLibrary(consumer);

  const show = createShow([card]);
  const search = createSearch([card]);
  const plan = createPlanner([card]);
  for (const key of [OLD_ID, 'earlier']) {
    const [hit] = search(plan(key)).results;
    assert.equal(hit.id, card.id);
    assert.equal(hit.renamedFrom, OLD_ID);
    assert.equal(show(key)?.renamedFrom, OLD_ID);
    assert.equal(show(key)?.id, card.id);
  }

  writeSite(directory, [card]);
  const redirects = readJson(join(directory, 'redirects.json'));
  assert.deepEqual(redirects, { [slug(OLD_ID)]: slug(card.id) });
  const page = readJson(join(directory, `api/v1/lemma/${slug(card.id)}.json`));
  assert.deepEqual(page, show(card.id));
});

test('an alias needs its re-export and can go only after a full minor series', (t) => {
  const directory = scratchLibrary(t, 'retire-');
  const card = libraryCard();
  const { before, after } = renameCard(directory, card);
  write(directory, 'src/Former.antt', '');
  assert.throws(() => surface([card], directory), /antt check/);

  RENAMES.pop();
  const retired = surface([card], directory);
  assert.throws(() => compare(before, retired, VERSION), /Removed/);
  assert.throws(() => compare(after, retired, '0.2.1'), /Removed/);
  compare(after, retired, '0.3.0');
});

test('only a usable Powers re-export preserves the external import', (t) => {
  const directory = scratchLibrary(t, 'powers-');
  write(directory, 'src/Lib.antt', 'pub mod Powers\npub mod Exponent\n');
  const source = [
    `from Prim.Native.Nat use ${NAT}`,
    `from std.Path use ${EQUALS}, refl`,
    `pub exp256 : (n : ${NAT}) → n ≡ n`,
    'exp256 n = refl',
    '',
  ];
  write(directory, 'src/Exponent.antt', source.join('\n'));
  RENAMES.push({
    old: 'rattle_lemmas.Powers.pow256',
    new: 'rattle_lemmas.Exponent.exp256',
    since: '0.1.2',
  });

  const line = 'pub from rattle_lemmas.Exponent use exp256 as pow256';
  write(directory, 'src/Powers.antt', `{-\n${line}\n-}\n`);
  assert.throws(() => checkRenames(directory), /antt check/);
  writeRenames(directory);

  const active = `${line} -- explanation\n`;
  write(directory, 'src/Powers.antt', active);
  checkRenames(directory);
  writeRenames(directory);
  assert.equal(readFileSync(join(directory, 'src/Powers.antt'), 'utf8'), active);
});

/** A project for a library of its own, with no renames in force. */
function scratchLibrary(t: TestContext, prefix: string): string {
  const saved = RENAMES.splice(0);
  t.after(() => RENAMES.splice(0, RENAMES.length, ...saved));
  const directory = tempDir(t, prefix);

  mkdirSync(join(directory, 'src'));
  write(directory, 'antt-project.json', JSON.stringify(PROJECT));
  return directory;
}

function write(directory: string, file: string, text: string) {
  writeFileSync(join(directory, file), text);
}

function libraryCard(): Registry {
  const card = readIndex().find(
    (entry) => entry.kind === Kind.RATTLE_LEMMAS && entry.family === 'family.51',
  );
  assert.ok(card?.kind === Kind.RATTLE_LEMMAS);
  return card;
}

/** Renames the card from `OLD_ID` and returns the contract on both sides of the change. */
function renameCard(directory: string, card: Registry) {
  const file = `src/${card.area}.antt`;
  copyFileSync(join(ROOT, file), join(directory, file));
  write(directory, 'src/Lib.antt', `pub mod Former\npub mod ${card.area}\n`);
  write(directory, 'src/Former.antt', '');
  const before = surface([{ ...card, id: OLD_ID, name: 'earlier' }], directory);

  RENAMES.push({ old: OLD_ID, new: card.id, since: VERSION });
  writeRenames(directory);
  return { before, after: surface([card], directory) };
}
