import assert from 'node:assert/strict';
import test from 'node:test';
import { describe } from './shape.mts';

test('a pattern ignores how variables are bound but keeps premises in parentheses', () => {
  const explicit = describe('(x y : A) \u2192 (x \u2261 y) \u2192 f x \u2261 f y');
  const implicit = describe('{i : B} \u2192 (j : B) \u2192 i \u2261 j \u2192 f i \u2261 f j');
  const withoutPremise = describe('(x y : A) \u2192 f x \u2261 f y');

  assert.equal(explicit.pattern, implicit.pattern);
  assert.notEqual(explicit.pattern, withoutPremise.pattern);
});

test('Path is an equation', () => {
  const path = describe('(x y : A) \u2192 Path A x y');
  const equation = describe('(a b : A) \u2192 a \u2261 b');

  assert.equal(path.pattern, equation.pattern);
});

test('an equivalence has the shapes of both implications', () => {
  const equivalence = describe('(p q : Bool) \u2192 (p \u2261 true) \u2194 (q \u2261 false)');
  const backwards = describe('(a b : Bool) \u2192 b \u2261 false \u2192 a \u2261 true');

  assert.ok(equivalence.directions.includes(backwards.mirrored));
});

test('reordering independent premises preserves argument relations', () => {
  const first = describe('(x y : A) \u2192 P x \u2192 Q y \u2192 f x y');
  const second = describe('(y x : A) \u2192 Q y \u2192 P x \u2192 f x y');

  assert.equal(first.reordered, second.reordered);
});
