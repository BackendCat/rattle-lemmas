import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeQuery, transliterate } from './spelling.mts';

test('ASCII operators are translated with or without spaces', () => {
  assert.equal(normalizeQuery('forall (x : Nat) -> x::xs /= ys'), '∀ (x : ℕ) → x ∷ xs ≢ ys');
});

test('qualified names and the = of named arguments stay as they are', () => {
  assert.equal(
    normalizeQuery('map (\\x. x) xs = f {A = Nat} native.Nat.add-zero'),
    'map (λ x. x) xs ≡ f {A = ℕ} native.Nat.add-zero',
  );
});

test('a transliterated goal reads as the original', () => {
  const goal = 'a ≤ b → ¬ p ⊎ ⊥';

  assert.equal(normalizeQuery(transliterate(goal)), goal);
});
