import assert from 'node:assert/strict';
import test from 'node:test';
import { readIndex } from '../catalog/read-index.mts';
import { createSearch } from '../search/search.mts';
import { createShow } from './show.mts';

test('adding a stored field cannot extend either public response', () => {
  const original = readIndex().find((c) => c.id === 'tactic.and-right')!;
  const extra = {
    ...original,
    privateNote: 'secret',
    sources: original.sources.map((s) => ({ ...s, privateNote: 'secret' })),
  };
  for (const card of [original, extra]) {
    const find = createSearch([card])({ name: card.id });
    const show = createShow([card])(card.id)!;
    assert.doesNotMatch(
      JSON.stringify([find, show]),
      /secret|fingerprint|also_proved_by|parameters|score|closest/,
    );
    assert.match(show.examples[0], /and-right a b hyp2 = grind$/);
    assert.deepEqual(find.results[0].examples, show.examples);
  }
});

test('a pasted example may use a lemma whose name matches the original goal', () => {
  const show = createShow(readIndex())('std.List.map-append')!;
  assert.ok(
    show.examples.some(
      (text) => text.includes('map-append-example :') && text.endsWith('grind (map-append)'),
    ),
  );
});
