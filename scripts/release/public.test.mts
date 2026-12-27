import assert from 'node:assert/strict';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { isFamily, Kind } from '../../cli/catalog/card.mts';
import { readAllCards, readIndex } from '../../cli/catalog/read-index.mts';
import { RENAMES } from '../../cli/catalog/renames.mts';
import { tempDir } from '../../cli/testing.mts';
import { writeAreas } from '../index/index-files.mts';
import { compare, surface } from './public.mts';

const CANDIDATE = '0.1.2';

test('an alias starts at the candidate version and spans a full minor series', (t) => {
  const saved = RENAMES.splice(0);
  t.after(() => RENAMES.push(...saved));

  const old = 'rattle_lemmas.Powers.pow256';
  const next = 'rattle_lemmas.Exponent.exp256';
  const before = surface([]);
  before.lemmas[old] = 'type';
  const moved = {
    ...before,
    lemmas: { ...before.lemmas, [next]: 'type' },
    aliases: { [old]: '0.0.0' },
  };

  assert.throws(() => compare(before, moved, CANDIDATE), /introduced/);
  moved.aliases[old] = CANDIDATE;
  compare(before, moved, CANDIDATE);

  const retired = { ...before, lemmas: { [next]: 'type' } };
  assert.throws(() => compare(moved, retired, '0.2.0'));
  assert.throws(() => compare(moved, { ...moved, aliases: { [old]: '0.1.0' } }, '0.2.0'));
  compare(moved, retired, '0.3.0');
});

test('only declarations outside nested and line comments are exported', (t) => {
  const dir = tempDir(t, 'exports-');
  const lines = [
    '-- opener {-',
    'pub real : True',
    'real = refl',
    '-- closer -}',
    '{- outer {- inner -}',
    'pub fake : True',
    'fake = refl',
    '-}',
  ];
  writeFileSync(join(dir, 'src.antt'), lines.join('\n'));
  assert.deepEqual(Object.keys(surface([], dir).exports), ['rattle_lemmas.real']);
});

test('moving the last Powers lemma removes just the obsolete area', (t) => {
  const dir = tempDir(t, 'areas-');
  writeFileSync(join(dir, 'other.json'), '[]');
  writeAreas(dir, [['Powers', []]]);
  writeAreas(dir, [['Exponent', []]]);
  assert.deepEqual(readdirSync(dir).sort(), ['Exponent.jsonl', 'areas.json', 'other.json']);
});

test('the contract includes CLI dispatch, closed results, limits and exported names', () => {
  const api = surface(readIndex());
  for (const [key, type] of [
    ['find.results[].match', '"name"|"same"|"similar"|"uses"'],
    ['find.readAs', '"goal"|"name"|"uses"'],
    ['show.kind', '"link-only"|"rattle"|"rattle-lemmas"|"rattle-private"|"tactic"'],
    ['show.exampleSources[].copiedFrom', 'string?'],
    ['show.instead.statement', 'string?'],
    ['show.requires', 'string?'],
  ]) {
    assert.equal(api.json[key], type, key);
  }

  assert.equal(api.flags['--version'], 'version root');
  assert.equal(api.limits['find_lemma.query'], '4096');
  assert.equal(api.exports['rattle_lemmas.Vendor.RattleGenerated.Prelude.Some'], 'present');
  assert.equal(api.exports['rattle_lemmas.Vendor.Rattle.core.specs.Traits.Cmp.Less'], 'present');
  assert.ok(Object.keys(api.lemmas).every((id) => api.exports[id] && api.definitions[id]));
});

test('a limit may grow but not shrink, and a tool may gain only optional inputs', () => {
  const api = surface(readIndex());
  const limited = (limit: string) => ({
    ...api,
    limits: { ...api.limits, 'find_lemma.query': limit },
  });
  const extended = (inputs: Record<string, string>) => ({ ...api, mcp: { ...api.mcp, ...inputs } });

  compare(api, limited('8192'), CANDIDATE);
  assert.throws(() => compare(api, limited('128'), CANDIDATE));
  const optional = { 'find_lemma.query': 'string?', 'show_lemma.extra': 'string?' };
  compare(api, extended(optional), CANDIDATE);
  assert.throws(() => compare(api, extended({ 'find_lemma.new': 'string' }), CANDIDATE));
});

test('removing projects and opening restricted statements leave the contract intact', () => {
  const cards = readIndex();
  const before = surface(cards);
  const withoutProjects = cards.filter(
    (card) => !card.mount?.reals_classical && !card.mount?.solver_examples,
  );
  compare(before, surface(withoutProjects), CANDIDATE);

  for (const card of cards) {
    card.statement ??= 'released';
  }
  compare(before, surface(cards), CANDIDATE);
});

test('flags can gain contexts and optional output can become guaranteed', () => {
  const api = surface(readIndex());
  const flags = (value: string) => ({ ...api, flags: { ...api.flags, '--json': value } });
  const requires = (type: string) => ({ ...api, json: { ...api.json, 'show.requires': type } });

  compare(api, flags('json setup show find'), CANDIDATE);
  compare(api, requires('string'), CANDIDATE);
  assert.throws(() => compare(api, flags('json setup show'), CANDIDATE));
  assert.throws(() => compare(api, flags('mode find show'), CANDIDATE));
  assert.throws(() => compare(requires('string'), api, CANDIDATE));
  assert.throws(() => compare(api, requires('number'), CANDIDATE));
});

test('the site contract covers manifest counts and bare listing records', () => {
  const api = surface(readIndex());
  for (const [key, type] of [
    ['kinds', 'object'],
    ['kinds.counts.*', 'number'],
    ['kinds.version', 'string'],
    ['kinds.rattleCommit', 'string'],
    ['kind.imports[]', 'string'],
    ['kind.results', undefined],
  ] as const) {
    assert.equal(api.json[key], type, key);
  }

  for (const key of ['kind.imports', 'kinds.counts.*']) {
    const json = { ...api.json };
    delete json[key];
    assert.throws(() => compare(api, { ...api, json }, CANDIDATE), /Removed/);
  }
});

test('every issued tactic id and statement is protected, including suffixed ids', () => {
  const cards = readAllCards();
  const api = surface(cards);
  for (const card of cards) {
    if (card.kind === Kind.TACTIC) {
      assert.equal(api.tactics[card.id], card.statement);
    } else if (card.kind === Kind.RATTLE_LEMMAS) {
      assert.equal(api.lemmas[card.id], card.statement);
    } else if (isFamily(card)) {
      assert.ok(api.unversioned[`${card.id.split('.')[0]}.*`]);
    } else {
      assert.ok(api.unversioned['Rattle declarations']);
    }
  }
});

test('a tactic can neither disappear nor change its statement', () => {
  const cards = readAllCards();
  const api = surface(cards);
  const counted = cards.find((card) => card.id === 'tactic.counted')!;
  const others = cards.filter((card) => card !== counted);

  assert.throws(() => compare(api, surface(others), CANDIDATE), /tactic.counted/);
  counted.statement = 'changed';
  assert.throws(() => compare(api, surface(cards), CANDIDATE), /tactic.counted/);
});
