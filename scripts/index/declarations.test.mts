import assert from 'node:assert/strict';
import test from 'node:test';
import { Kind } from '../../cli/catalog/card.mts';
import { harvest, moduleArgs, moduleParameters, stripComments } from './declarations.mts';

test('extracts multiline signatures and private helpers with source lines', () => {
  const text = [
    '{- pub fake : x \u2261 y -}',
    'mod _ {A : Type 0} where',
    '  pub equal : (x : A)',
    '    \u2192 x \u2261 x -- by reflexivity',
    '  equal x = helper x',
    '    where',
    '      helper : (y : A) \u2192 y \u2261 y',
    '      helper y = refl',
    '  pub count : A \u2192 Bool',
    '  count _ = true',
  ].join('\n');
  const heads = harvest(stripComments(text));
  assert.deepEqual(
    heads.map((h) => [h.line, h.name, h.exported]),
    [
      [3, 'equal', true],
      [7, 'helper', false],
    ],
  );
  assert.equal(heads[0].statement, '{A : Type 0} \u2192 (x : A) \u2192 x \u2261 x');
});

test('section-local references receive explicit arguments in consumer scope', () => {
  const heads = harvest(
    [
      'mod _ {ℓ} {A : Type ℓ} (dec : (x y : A) → Dec (x ≡ y)) where',
      '  abbrev pub idx_of : A → List A → ℕ',
      '  idx_of a xs = zero',
      '  pub idx_of-le-length : (l : List A) (a : A) → idx_of a l ≤ length l',
      '  idx_of-le-length l a = refl',
      'pub outside : idx_of test a xs ≡ zero',
      'outside = refl',
    ].join('\n'),
  );
  assert.match(heads[0].statement, /→ idx_of dec a l ≤ length l$/);
  assert.equal(heads[1].statement, 'idx_of test a xs ≡ zero');
});

test('nested sections apply only the parameters of the defining section', () => {
  const heads = harvest(
    [
      'mod _ (x y : A) where',
      '  pub f : A → A',
      '  f a = a',
      '  mod _ (z : A) where',
      '    pub g : A → A',
      '    g a = a',
      '    pub law : f z ≡ g x',
      '    law = refl',
    ].join('\n'),
  );
  assert.equal(heads[0].statement, '(x y : A) → (z : A) → f x y z ≡ g x y z x');
});

test('the public index prints decision procedures and omits failed section types', async () => {
  const { readIndex } = await import('../../cli/catalog/read-index.mts');
  const cards = readIndex('List');
  const card = cards.find((c) => c.name === 'idx_of-le-length' && c.kind === Kind.RATTLE);
  assert.match(card?.statement ?? '', /idx_of dec a l ≤ length l$/);
  assert.ok(
    !cards.some((c) => 'module' in c && c.module === 'std.List' && c.name === 'sum-append'),
  );
});

test('public imports instantiate multiline and instance-parameterized modules', async () => {
  const { readIndex } = await import('../../cli/catalog/read-index.mts');
  const module = (area: string, name: string) =>
    readIndex(area).filter((c) => 'module' in c && c.module === name && c.kind === Kind.RATTLE);
  const cards = module('M', 'std.M.Indexed');
  assert.equal(cards.length, 10);
  const indexed = cards.find((c) => c.id === 'std.M.Indexed.out-hold');
  assert.equal(indexed?.imports?.[0], 'from std.M.Indexed S P next use out-hold');
  assert.equal(indexed.statement, '(i : I) (t : F M i) → out i (hold i t) ≡ t');
  const reexport = readIndex('List').find((c) => c.id === 'std.List.Basic.Sublist-refl');
  assert.equal(reexport?.imports?.[0], 'from std.List.Sublist {ℓ} use refl');
  assert.equal(reexport.statement, "{ℓ'} {A : Type ℓ'} → (l : List A) → Sublist l l");
  const casts = module('Casts', 'solver_examples.Casts');
  assert.equal(casts.length, 19);
  for (const card of casts) {
    assert.equal(
      card.imports?.[0],
      `from solver_examples.Casts {ℓ} {R = R} ⦃F = F⦄ use ${card.name}`,
    );
  }
});

test('module imports distinguish top-level groups from binders in their types', () => {
  const parameters = moduleParameters(
    [
      'mod Sub',
      'mod Foo {ℓ κ} {A : Type ℓ} (f g : (x : A) → A)',
      '    (δ : A → Type κ) where',
      'mod _ (a : A) where',
    ].join('\n'),
  );
  assert.equal(moduleArgs(parameters), ' f g δ');
  assert.equal(moduleArgs('{ℓ κ} {A : Type ℓ} ⦃p : (x : A) → B x⦄'), ' {ℓ, κ} {A = A} ⦃p = p⦄');
  assert.equal(moduleParameters('mod Sub\nmod _ (a : A) where'), '');
});

test('section records and projected values take arguments before projection', () => {
  const [head] = harvest(
    [
      'mod _ (t : T) where',
      '  pub record R (x : A) : Type 0 where',
      '    pub a : A',
      '  abbrev pub f : R t.x',
      '  f = value',
      '  pub law : (x : R t.x) → f.a ≡ x.a',
      '  law x = refl',
    ].join('\n'),
  );
  assert.equal(head.statement, '(t : T) → (x : R t t.x) → (f t).a ≡ x.a');
});
