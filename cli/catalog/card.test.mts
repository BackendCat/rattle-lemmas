import assert from 'node:assert/strict';
import test from 'node:test';
import { disambiguate, isUpstream } from './card.mts';
import { readAllCards } from './read-index.mts';

test('ids are unique', () => {
  const ids = readAllCards().map(({ id }) => id);

  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('native.List.drop-take'));
});

test('ids follow from names, statements and order, not from line numbers', () => {
  const declarations = readAllCards().filter(isUpstream);
  const renumbered = declarations.map(({ module, name, fingerprint }) => ({
    id: `${module}.${name}`,
    fingerprint,
  }));

  disambiguate(renumbered);

  assert.deepEqual(
    renumbered.map(({ id }) => id),
    declarations.map(({ id }) => id),
  );
});
