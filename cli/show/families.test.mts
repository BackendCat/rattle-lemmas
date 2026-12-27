import assert from 'node:assert/strict';
import { unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { writeSite } from '../../scripts/release/site.mts';
import { declarationOf, isFamily, Kind } from '../catalog/card.mts';
import { records } from '../catalog/jsonl.mts';
import { readIndex } from '../catalog/read-index.mts';
import { RELEASE, ROOT, readJson } from '../paths.mts';
import { QueryMode } from '../query/query.mts';
import { createSearch } from '../search/search.mts';
import { tempDir } from '../testing.mts';
import type { Listing } from './output.mts';
import { createShow } from './show.mts';

const cards = readIndex();
const families = cards.filter(isFamily);
const show = createShow(cards);
const search = createSearch(cards);

test('a family answers with a more general declaration and its own statement', () => {
  const id = 'family.167';
  for (const answer of [show(id)!, search({ mode: QueryMode.NAME, name: id }).results[0]]) {
    assert.equal(answer.id, 'native.Bits.bit_and-two-pow-sub-one');
    assert.match(answer.statement!, /^\(k n :/);
    assert.match(answer.evidence!.statement!, /bit_and x 15/);
    assert.match(answer.evidence!.application!, /bit_and-two-pow-sub-one 4 x/);
  }
});

test('every resolved family shows its declaration and says where the two differ', () => {
  for (const family of families) {
    const target = declarationOf(family);
    if (!target) continue;

    const declaration = cards.find(({ id }) => id === target)!;
    const shown = show(target)!;
    const mayDiffer =
      family.statement &&
      family.statement !== shown.statement &&
      family.fingerprint !== declaration.fingerprint;

    for (const answer of [
      show(family.id)!,
      search({ mode: QueryMode.NAME, name: family.id }).results[0],
    ]) {
      assert.equal(answer.id, target);
      assert.deepEqual(answer.imports, shown.imports);
      assert.equal(answer.statement, shown.statement);
      assert.equal(answer.evidence!.id, family.id);
      assert.equal(answer.evidence!.statement, family.statement);
      if (mayDiffer) {
        assert.ok(answer.evidence!.application || answer.evidence!.warning, family.id);
      }
    }
  }
});

test('a family links to the replacement of its declaration when their premises differ', () => {
  const replaced = Object.keys(readJson<object>(join(ROOT, 'data/review/replacements.json')));
  const answers = replaced.map((id) => {
    const family = families.find((candidate) => declarationOf(candidate) === id)!;
    return { family: show(family.id)!, replacement: show(id)!.instead! };
  });

  for (const { family, replacement } of answers) {
    assert.equal(family.related ?? family.instead?.id, replacement.id);
  }
  const related = answers.filter(({ family }) => family.related);
  assert.equal(related.length, 12);
  assert.ok(related.every(({ family }) => !family.instead));
  assert.equal(show('family.70')!.related, 'tactic.eight');
});

test('family URLs resolve without duplicating the declaration in site listings', (t) => {
  const directory = tempDir(t, 'site-');
  const api = join(directory, 'api/v1');
  const family = 'family.51';
  const target = show(family)!.id;

  writeSite(
    directory,
    cards.filter(({ id }) => id === family || id === target),
  );

  assert.deepEqual(readJson(join(api, 'lemma', `${family}.json`)), show(family));
  assert.deepEqual(readJson(join(api, 'kinds.json')), {
    ...RELEASE,
    counts: { [Kind.RATTLE_LEMMAS]: 1 },
  });
  const [listed] = records<Listing>(join(api, 'kind/rattle-lemmas.jsonl'), { count: 1 });
  assert.equal(listed.id, target);
  assert.equal(listed.evidence, undefined);
});

test('old JSON site listings require a clean output directory', (t) => {
  const directory = tempDir(t, 'site-');
  writeSite(directory, []);
  writeFileSync(join(directory, 'api/v1/kind/tactic.json'), '{}');

  assert.throws(() => writeSite(directory, cards), /Old site listing .*tactic.json/);
});

test('a site build refuses left-over cards and current JSONL listings', (t) => {
  const directory = tempDir(t, 'site-');
  writeSite(directory, [cards.find(({ id }) => id === 'native.List.drop-drop')!]);
  assert.throws(() => writeSite(directory, []), /Old site listing .*jsonl/);
  unlinkSync(join(directory, 'api/v1/kind/rattle.jsonl'));
  assert.throws(() => writeSite(directory, []), /Old site .*drop-drop.json/);
});

test('the witness that reviewers selected comes first', () => {
  const selected = families.filter(({ witness }) => witness);
  assert.ok(selected.some(declarationOf));
  assert.ok(!selected.every(declarationOf));

  for (const { id, sources, witness } of selected) {
    const ordered = [sources[witness!], ...sources.toSpliced(witness!, 1)];
    const shown = show(id)!;
    const [hit] = search({ mode: QueryMode.NAME, name: id }).results;

    assert.deepEqual(shown.evidence?.sources ?? shown.sources, ordered, id);
    if (hit.evidence || hit.sources) {
      assert.deepEqual(hit.evidence?.sources ?? hit.sources, ordered, id);
    }
  }
});

test('an import from a module with parameters comes with a file that has them', () => {
  const declaration = show('family.17')!.id;
  for (const id of ['family.17', declaration, 'solver_examples.Casts.nat-sub']) {
    const shown = show(id)!;
    const [hit] = search({ mode: QueryMode.NAME, name: id }).results;

    assert.ok(shown.moduleParameters, id);
    assert.ok(shown.importFile!.includes(`mod Consumer ${shown.moduleParameters} where`));
    assert.ok(shown.importFile!.includes(shown.imports[0]));
    assert.equal(hit.moduleParameters, shown.moduleParameters);
    assert.deepEqual(hit.imports, shown.imports);
    assert.ok(!('importFile' in hit));
  }
  assert.match(show('solver_examples.Casts.nat-sub')!.importFile!, /^from .* use .+\n/);
});

test('an ordinary import has no module parameters', () => {
  const id = 'native.List.drop-drop';
  const shown = show(id)!;
  const [hit] = search({ mode: QueryMode.NAME, name: id }).results;

  assert.ok(!('importFile' in shown));
  assert.ok(!('moduleParameters' in shown));
  assert.ok(!('moduleParameters' in hit));
});

test('a checked application identifies a different spelling of the family definition', () => {
  const id = 'family.77';
  for (const result of [show(id)!, search({ mode: QueryMode.NAME, name: id }).results[0]]) {
    assert.match(result.evidence!.application!, /from native.List use length/);
    assert.match(result.evidence!.warning ?? '', /native\.List\.length.*std\.List\.length/);
  }
});
