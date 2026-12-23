import assert from 'node:assert/strict';
import test from 'node:test';
import { describe } from './shape.mts';

test('a pattern ignores how variables are bound but keeps premises in parentheses', () => {
  const explicit = describe('(x y : A) → (x ≡ y) → f x ≡ f y');
  const implicit = describe('{i : B} → (j : B) → i ≡ j → f i ≡ f j');
  const withoutPremise = describe('(x y : A) → f x ≡ f y');

  assert.equal(explicit.pattern, implicit.pattern);
  assert.notEqual(explicit.pattern, withoutPremise.pattern);
});

test('Path is an equation', () => {
  const path = describe('(x y : A) → Path A x y');
  const equation = describe('(a b : A) → a ≡ b');

  assert.equal(path.pattern, equation.pattern);
});

test('an equivalence has the shapes of both implications', () => {
  const equivalence = describe('(p q : Bool) → (p ≡ true) ↔ (q ≡ false)');
  const backwards = describe('(a b : Bool) → b ≡ false → a ≡ true');

  assert.ok(equivalence.directions.includes(backwards.mirrored));
});

test('reordering independent premises preserves argument relations', () => {
  const first = describe('(x y : A) → P x → Q y → f x y');
  const second = describe('(y x : A) → Q y → P x → f x y');

  assert.equal(first.reordered, second.reordered);
});
