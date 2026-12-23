import assert from 'node:assert/strict';
import test from 'node:test';
import { disambiguate, fingerprint, isUpstream, signature } from './card.mts';
import { readAllCards } from './read-index.mts';

test('fingerprints ignore whitespace, variable names and the order of definitions', () => {
  const statement = '(x y : A) → take x ≡ y';
  const respelled = '(i  j:A)\n → take i ≡ j';

  assert.equal(fingerprint(statement), fingerprint(respelled));
  assert.equal(fingerprint(statement, ['x', 'y']), fingerprint(respelled, ['y', 'x', 'x']));
});

test('fingerprints tell apart the roles of variables and the modules of definitions', () => {
  const statement = '(x y : A) → take x ≡ y';

  assert.notEqual(fingerprint(statement), fingerprint('(x y : A) → take y ≡ x'));
  assert.notEqual(
    fingerprint(statement, ['native.List.take']),
    fingerprint(statement, ['my.take']),
  );
});

test('a signature lists the definitions without the variables', () => {
  const { names } = signature('(x y : A) → take x ≡ y');

  assert.deepEqual(names, ['A', 'take', '≡']);
});

test('lambda binders do not capture names outside their group', () => {
  assert.equal(fingerprint('map (λ a. a) a'), fingerprint('map (λ b. b) a'));
});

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
