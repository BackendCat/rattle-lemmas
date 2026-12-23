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
  for (const goal of [
    'a ≤ b → ¬ p ⊎ ⊥',
    'x ≤± y → x ≤±ℝ z',
    'p ≤ℚ q → m ≤ℕ n *ℕ k ^ℕ 2',
    'P ∨₁ Q → p ≡ᵖ q → x ≤ᶻ y → xs ++ₗ ys ≡ x ∷ᴸ xs',
    "{ℓ₁ ℓ'} → to_ℕᵇ b ≡ 1",
  ]) {
    assert.equal(normalizeQuery(transliterate(goal)), goal);
  }
});

test('a name after an operator without spaces stays a name', () => {
  for (const [compact, spaced] of [
    ['n<=Nat.suc n', 'n ≤ Nat.suc n'],
    ['n=Nat.suc m', 'n ≡ Nat.suc m'],
    ['n<=native.Nat.suc n', 'n ≤ native.Nat.suc n'],
    ['a+Nat.suc b', 'a+Nat.suc b'],
    ['a*Nat.suc b', 'a*Nat.suc b'],
    ['p<=ℚ_set q', 'p ≤ ℚ_set q'],
    ['x<=½', 'x ≤ ½'],
    ['m=Nat-x', 'm ≡ Nat-x'],
    ['m=Nat₁', 'm ≡ Nat₁'],
    ["m<=Nat'", "m ≤ Nat'"],
    ['m=NatExpr', 'm ≡ NatExpr'],
  ]) {
    assert.equal(normalizeQuery(compact), spaced);
  }
});

test('an operator with a suffix is split from the operand before it', () => {
  assert.equal(normalizeQuery('one<=ᶠ r'), 'one ≤ᶠ r');
  assert.equal(normalizeQuery('(f x)<=± y'), '(f x) ≤± y');
  assert.equal(normalizeQuery('N.◌<=ᶠ◌ a b'), 'N.◌≤ᶠ◌ a b');
});

test('Nat is translated where it ends an operator or a name', () => {
  assert.equal(normalizeQuery('m <=Nat (n *Nat k)'), 'm ≤ℕ (n *ℕ k)');
  assert.equal(normalizeQuery('f (to_Nat, *Nat)'), 'f (to_ℕ, *ℕ)');
  assert.equal(normalizeQuery('to_Natᵇ b = from_Nat'), 'to_ℕᵇ b ≡ from_ℕ');
  assert.equal(normalizeQuery('to_Nat(from_Nat n) = n'), 'to_ℕ(from_ℕ n) ≡ n');
  assert.equal(normalizeQuery('f {to_Nat} [*Nat] to_Nat:T'), 'f {to_ℕ} [*ℕ] to_ℕ:T');
});

test('an operator without a suffix is still split from its operands', () => {
  assert.equal(normalizeQuery('x<=π'), 'x ≤ π');
  assert.equal(normalizeQuery('T=Nat'), 'T ≡ ℕ');
  assert.equal(normalizeQuery('(n:Nat)->0<=n'), '(n:ℕ) → 0 ≤ n');
});
