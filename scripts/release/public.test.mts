import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { isFamily, Kind } from '../../cli/catalog/card.mts';
import { readAllCards, readIndex } from '../../cli/catalog/read-index.mts';
import { renames } from '../../cli/catalog/renames.mts';
import { writeAreas } from '../index/index-files.mts';
import { compare, surface } from './public.mts';

test('an alias starts at the candidate version and spans a full minor series', (t) => {
  const saved = renames.splice(0);
  t.after(() => renames.push(...saved));
  const old = 'rattle_lemmas.Powers.pow256';
  const next = 'rattle_lemmas.Exponent.exp256';
  const before = surface([]);
  before.lemmas[old] = 'type';
  const moved = {
    ...before,
    lemmas: { ...before.lemmas, [next]: 'type' },
    aliases: { [old]: '0.0.0' },
  };
  assert.throws(() => compare(before, moved, '0.1.2'), /introduced/);
  moved.aliases[old] = '0.1.2';
  compare(before, moved, '0.1.2');
  const retired = { ...before, lemmas: { [next]: 'type' } };
  assert.throws(() => compare(moved, retired, '0.2.0'));
  assert.throws(() => compare(moved, { ...moved, aliases: { [old]: '0.1.0' } }, '0.2.0'));
  compare(moved, retired, '0.3.0');
});

test('moving the last Powers lemma removes just the obsolete area', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'areas-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'other.json'), '[]');
  writeAreas(dir, [['Powers', []]]);
  writeAreas(dir, [['Exponent', []]]);
  assert.deepEqual(readdirSync(dir).sort(), ['Exponent.jsonl', 'areas.json', 'other.json']);
});

test('the contract includes CLI dispatch, closed results, limits and exported names', () => {
  const api = surface(readIndex());
  assert.equal(api.flags['--version'], 'version root');
  assert.equal(api.json['find.results[].match'], '"name"|"same"|"similar"|"uses"');
  assert.equal(api.json['find.readAs'], '"goal"|"name"|"uses"');
  assert.equal(
    api.json['show.kind'],
    '"link-only"|"rattle"|"rattle-lemmas"|"rattle-private"|"tactic"',
  );
  assert.equal(api.json['show.exampleSources[].copiedFrom'], 'string?');
  assert.equal(api.json['show.instead.statement'], 'string?');
  assert.equal(api.json['show.requires'], 'string?');
  assert.equal(api.exports['rattle_lemmas.Vendor.RattleGenerated.Prelude.Some'], 'present');
  assert.equal(api.exports['rattle_lemmas.Vendor.Rattle.core.specs.Traits.Cmp.Less'], 'present');
  assert.ok(Object.keys(api.lemmas).every((id) => api.exports[id] && api.definitions[id]));
  assert.equal(api.limits['find_lemma.query'], '4096');
  assert.throws(() =>
    compare(api, { ...api, limits: { ...api.limits, 'find_lemma.query': '128' } }, '0.1.2'),
  );
  assert.throws(() =>
    compare(api, { ...api, mcp: { ...api.mcp, 'find_lemma.new': 'string' } }, '0.1.2'),
  );
  compare(
    api,
    {
      ...api,
      limits: { ...api.limits, 'find_lemma.query': '8192' },
      mcp: { ...api.mcp, 'find_lemma.query': 'string?', 'show_lemma.extra': 'string?' },
    },
    '0.1.2',
  );
});

test('removing projects and opening restricted statements leave the contract intact', () => {
  const cards = readIndex();
  const before = surface(cards);
  compare(
    before,
    surface(cards.filter((c) => !c.mount?.reals_classical && !c.mount?.solver_examples)),
    '0.1.2',
  );
  for (const c of cards) c.statement ??= 'released';
  compare(before, surface(cards), '0.1.2');
});

test('flags can gain contexts and optional output can become guaranteed', () => {
  const api = surface(readIndex());
  const flags = (value: string) => ({ ...api, flags: { ...api.flags, '--json': value } });
  const requires = (type: string) => ({ ...api, json: { ...api.json, 'show.requires': type } });
  compare(api, flags('json setup show find'), '0.1.2');
  compare(api, requires('string'), '0.1.2');
  assert.throws(() => compare(api, flags('json setup show'), '0.1.2'));
  assert.throws(() => compare(api, flags('mode find show'), '0.1.2'));
  assert.throws(() => compare(requires('string'), api, '0.1.2'));
  assert.throws(() => compare(api, requires('number'), '0.1.2'));
});

test('the site contract covers manifest counts and bare listing records', () => {
  const api = surface(readIndex());
  assert.equal(api.json.kinds, 'object');
  assert.equal(api.json['kinds.counts.*'], 'number');
  assert.equal(api.json['kinds.version'], 'string');
  assert.equal(api.json['kinds.rattle'], 'string');
  assert.equal(api.json['kind.imports[]'], 'string');
  assert.equal(api.json['kind.results'], undefined);
  for (const key of ['kind.imports', 'kinds.counts.*']) {
    const json = { ...api.json };
    delete json[key];
    assert.throws(() => compare(api, { ...api, json }, '0.1.2'), /Removed/);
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
  const counted = cards.find((c) => c.id === 'tactic.counted')!;
  assert.throws(
    () => compare(api, surface(cards.filter((c) => c !== counted)), '0.1.2'),
    /tactic.counted/,
  );
  counted.statement = 'changed';
  assert.throws(() => compare(api, surface(cards), '0.1.2'), /tactic.counted/);
});
