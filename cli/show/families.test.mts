import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { writeSite } from '../../scripts/index/site.mts';
import { declarationOf, isFamily } from '../catalog/card.mts';
import { records } from '../catalog/jsonl.mts';
import { readIndex } from '../catalog/read-index.mts';
import { RELEASE, ROOT, readJson } from '../paths.mts';
import { createSearch } from '../search/search.mts';
import { createShow } from './show.mts';

const cards = readIndex();
const show = createShow(cards);
const search = createSearch(cards);

test('family lookups distinguish the declaration from the hand-proved statement', () => {
  const id = 'family.167';
  for (const item of [show(id)!, search({ name: id }).results[0]]) {
    assert.equal(item.id, 'native.Bits.bit_and-two-pow-sub-one');
    assert.match(item.statement!, /^\(k n :/);
    assert.match(item.evidence!.statement!, /bit_and x 15/);
    assert.match(item.evidence!.application!, /bit_and-two-pow-sub-one 4 x/);
  }
  for (const card of cards) {
    if (!isFamily(card)) continue;
    const target = declarationOf(card);
    if (!target) continue;
    const actual = show(target)!;
    for (const row of [show(card.id)!, search({ name: card.id }).results[0]]) {
      assert.equal(row.id, target);
      assert.deepEqual(row.imports, actual.imports);
      assert.equal(row.statement, actual.statement);
      assert.equal(row.evidence!.id, card.id);
      assert.equal(row.evidence!.statement, card.statement);
      if (
        card.statement &&
        card.statement !== actual.statement &&
        card.fingerprint !== cards.find((c) => c.id === target)!.fingerprint
      ) {
        assert.ok(row.evidence?.application || row.evidence?.warning, card.id);
      }
    }
  }
});

test('families retain reviewed links to replacements with different premises', () => {
  assert.equal(show('family.70')!.related, 'tactic.eight');
  let links = 0;
  for (const id of Object.keys(readJson<object>(join(ROOT, 'data/replacements.json')))) {
    const replacement = show(id)!.instead!;
    const family = cards.find((c) => 'declaration' in c && c.declaration === id)!;
    const answer = show(family.id)!;
    if (answer.related) {
      assert.equal(answer.instead, undefined);
      links++;
    }
    assert.equal(answer.related ?? answer.instead?.id, replacement.id);
  }
  assert.equal(links, 12);
});

test('family URLs resolve without duplicating the declaration in site listings', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'site-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const family = 'family.51';
  const target = show(family)!.id;
  writeSite(
    dir,
    [family, target].map((id) => cards.find((c) => c.id === id)!),
  );
  const api = join(dir, 'api/v1');
  assert.deepEqual(readJson(join(api, 'lemma', `${family}.json`)), show(family));
  assert.deepEqual(readJson(join(api, 'kinds.json')), {
    ...RELEASE,
    counts: { 'rattle-lemmas': 1 },
  });
  const results = records<{ id: string; evidence?: unknown }>(
    join(api, 'kind/rattle-lemmas.jsonl'),
    { count: 1 },
  );
  assert.deepEqual(
    results.map((row) => row.id),
    [target],
  );
  assert.equal(results[0].evidence, undefined);
});

test('old JSON site listings require a clean output directory', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'site-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeSite(dir, []);
  writeFileSync(join(dir, 'api/v1/kind/tactic.json'), '{}');
  assert.throws(() => writeSite(dir, cards), /Old site listing .*tactic.json/);
});

test('resolved and link-only families put the selected witness first', () => {
  const kinds = new Set<string>();
  for (const card of cards) {
    if (!isFamily(card) || !card.witness) continue;
    const ordered = [...card.sources];
    ordered.unshift(...ordered.splice(card.witness, 1));
    const item = show(card.id)!;
    const hit = search({ name: card.id }).results[0];
    kinds.add(item.evidence ? 'resolved' : 'link-only');
    assert.deepEqual(item.evidence?.sources ?? item.sources, ordered, card.id);
    if (hit.evidence || hit.sources) {
      assert.deepEqual(hit.evidence?.sources ?? hit.sources, ordered, card.id);
    }
  }
  assert.equal(kinds.size, 2);
});

test('parameterized imports include their module context through every lookup', () => {
  const declaration = show('family.17')!.id;
  for (const id of ['family.17', declaration, 'solver_examples.Casts.nat-sub']) {
    const item = show(id)!;
    const hit = search({ name: id }).results[0];
    assert.ok(item.moduleParameters, id);
    assert.equal(hit.moduleParameters, item.moduleParameters);
    assert.ok(!('importFile' in hit));
    assert.deepEqual(hit.imports, item.imports);
    assert.ok(item.importFile!.includes(`mod Consumer ${item.moduleParameters} where`));
    assert.ok(item.importFile!.includes(item.imports[0]));
  }
  assert.match(show('solver_examples.Casts.nat-sub')!.importFile!, /^from .* use .+\n/);
  assert.equal(show('native.List.drop-drop')!.importFile, undefined);
  assert.equal(show('native.List.drop-drop')!.moduleParameters, undefined);
  assert.ok(!('moduleParameters' in search({ name: 'native.List.drop-drop' }).results[0]));
});
