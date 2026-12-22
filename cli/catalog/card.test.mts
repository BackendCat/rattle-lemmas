import assert from 'node:assert/strict';
import test from 'node:test';
import { fingerprint, signature } from './card.mts';

test('fingerprints ignore whitespace, binder spelling and name order', () => {
  const a = '(x y : A) \u2192 take x \u2261 y';
  const b = '(i  j:A)\n \u2192 take i \u2261 j';
  assert.equal(fingerprint(a), fingerprint(b));
  assert.equal(fingerprint(a, ['x', 'y']), fingerprint(b, ['y', 'x', 'x']));
  assert.notEqual(fingerprint(a, ['native.List.take']), fingerprint(a, ['my.take']));
  assert.notEqual(fingerprint(a), fingerprint('(x y : A) \u2192 take y \u2261 x'));
  assert.deepEqual(signature(a).names, ['A', 'take', '\u2261']);
});

test('lambda binders do not capture names outside their group', () => {
  assert.equal(fingerprint('map (\u03bb a. a) a'), fingerprint('map (\u03bb b. b) a'));
});
