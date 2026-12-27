import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { Kind } from '../catalog/card.mts';
import { readIndex } from '../catalog/read-index.mts';
import { guideText, resultText } from '../commands/text.mts';
import { QueryMode } from '../query/query.mts';
import { createSearch } from '../search/search.mts';
import { tempDir } from '../testing.mts';
import { createShow } from './show.mts';

const cards = readIndex();

test('the printed checkout stops before git if rattle already exists', (t) => {
  const cwd = tempDir(t, 'checkout-');
  const [command] = createShow(cards)('native.List.drop-drop')!.steps;
  const script = `git() { echo git; }\n${command}`;
  const run = () => spawnSync('bash', ['-c', script], { cwd, encoding: 'utf8' });
  const fresh = run();
  assert.equal(fresh.status, 0, fresh.stderr);
  assert.equal(fresh.stdout, 'git\ngit\ngit\n');
  const existing = run();
  assert.notEqual(existing.status, 0);
  assert.equal(existing.stdout, '');
});

test('adding a stored field cannot extend either public response', () => {
  const original = cards.find(({ id }) => id === 'tactic.and-right')!;
  const extended = {
    ...original,
    privateNote: 'secret',
    sources: original.sources.map((source) => ({ ...source, privateNote: 'secret' })),
  };

  for (const card of [original, extended]) {
    const reply = createSearch([card])({ mode: QueryMode.NAME, name: card.id });
    const shown = createShow([card])(card.id)!;

    assert.doesNotMatch(
      JSON.stringify([reply, shown]),
      /secret|fingerprint|alsoProvedBy|parameters|score|closest/,
    );
    assert.match(shown.examples[0], /and-right a b hyp2 = grind$/);
    assert.deepEqual(reply.results[0].examples, shown.examples);
  }
});

test('a pasted example may use a lemma whose name matches the original goal', () => {
  const { examples } = createShow(cards)('std.List.map-append')!;

  assert.ok(
    examples.some(
      (file) => file.includes('map-append-example :') && file.endsWith('grind (map-append)'),
    ),
  );
});

test('private helpers may depend on premises of an enclosing proof', () => {
  const id = 'Rattle.core.specs.Derive.Paths.by_order';
  const detail = createShow(cards)(id)!;
  const result = createSearch(cards)({ mode: QueryMode.NAME, name: id }).results[0];
  assert.equal(result.id, id);
  assert.equal(detail.notice, undefined);
  assert.match(guideText(detail), /surrounding proof/);
  assert.match(resultText(result), /surrounding proof/);
  assert.equal(result.notice, detail.notice);
  const specific = cards.find((card) => card.kind === Kind.RATTLE_PRIVATE && card.notice)!;
  assert.equal(createShow(cards)(specific.id)!.notice, specific.notice);
});
