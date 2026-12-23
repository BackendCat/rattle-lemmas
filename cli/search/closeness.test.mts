import assert from 'node:assert/strict';
import test from 'node:test';
import { Closeness, compareShapes } from './closeness.mts';
import { describe } from './shape.mts';

test('a pair of statements gets its strongest likeness, and stronger ones rank higher', () => {
  const goal = '(x y : A) → P x → Q y → f x ≡ g y';
  const candidates = [
    goal,
    '(x : A) (y : A) → P x → Q y → f x ≡ g y',
    '(x y : A) → P x → Q y → g y ≡ f x',
    '(x y : A) → Q y → P x → f x ≡ g y',
    '(x y : A) → P x → (Q y) ↔ (f x ≡ g y)',
    '(x y : A) → P x → Q y → (f x) ≡ g (y)',
    '(x y : A) → P x → g y ≡ g y',
  ];

  const found = candidates.map((candidate) => compareShapes(describe(goal), describe(candidate)));

  assert.deepEqual(found, [
    Closeness.SAME_TEXT,
    Closeness.SAME_PATTERN,
    Closeness.MIRRORED_EQUATIONS,
    Closeness.REORDERED_PREMISES,
    Closeness.ONE_DIRECTION,
    Closeness.REGROUPED,
    Closeness.NONE,
  ]);
  assert.deepEqual(
    found,
    found.toSorted((left, right) => right - left),
  );
});
