import assert from 'node:assert/strict';
import test from 'node:test';
import { Closeness, compareShapes } from './closeness.mts';
import { describe } from './shape.mts';

test('a pair of statements gets its strongest likeness, and stronger ones rank higher', () => {
  const goal = '(x y : A) \u2192 P x \u2192 Q y \u2192 f x \u2261 g y';
  const candidates = [
    goal,
    '(x : A) (y : A) \u2192 P x \u2192 Q y \u2192 f x \u2261 g y',
    '(x y : A) \u2192 P x \u2192 Q y \u2192 g y \u2261 f x',
    '(x y : A) \u2192 Q y \u2192 P x \u2192 f x \u2261 g y',
    '(x y : A) \u2192 P x \u2192 (Q y) \u2194 (f x \u2261 g y)',
    '(x y : A) \u2192 P x \u2192 Q y \u2192 (f x) \u2261 g (y)',
    '(x y : A) \u2192 P x \u2192 g y \u2261 g y',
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
