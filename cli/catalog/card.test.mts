import assert from 'node:assert/strict';
import test from 'node:test';
import { disambiguate, fingerprint, isUpstream, signature } from './card.mts';
import { readAllCards } from './read-index.mts';

test('fingerprints ignore whitespace, variable names and the order of definitions', () => {
  const statement = '(x y : A) \u2192 take x \u2261 y';
  const respelled = '(i  j:A)\n \u2192 take i \u2261 j';

  assert.equal(fingerprint(statement), fingerprint(respelled));
  assert.equal(fingerprint(statement, ['x', 'y']), fingerprint(respelled, ['y', 'x', 'x']));
});

test('fingerprints tell apart the roles of variables and the modules of definitions', () => {
  const statement = '(x y : A) \u2192 take x \u2261 y';

  assert.notEqual(fingerprint(statement), fingerprint('(x y : A) \u2192 take y \u2261 x'));
  assert.notEqual(
    fingerprint(statement, ['native.List.take']),
    fingerprint(statement, ['my.take']),
  );
});

test('a signature lists the definitions without the variables', () => {
  const { names } = signature('(x y : A) \u2192 take x \u2261 y');

  assert.deepEqual(names, ['A', 'take', '\u2261']);
});

test('lambda binders do not capture names outside their group', () => {
  assert.equal(fingerprint('map (\u03bb a. a) a'), fingerprint('map (\u03bb b. b) a'));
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
