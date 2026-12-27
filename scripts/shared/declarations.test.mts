import assert from 'node:assert/strict';
import test from 'node:test';
import { Kind } from '../../cli/catalog/card.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { moduleArgs, moduleParameters, readHeads, stripComments } from './declarations.mts';

test('extracts multiline signatures and private helpers with source lines', () => {
  const text = [
    '{- pub fake : x ≡ y -}',
    'mod _ {A : Type 0} where',
    '  pub equal : (x : A)',
    '    → x ≡ x -- by reflexivity',
    '  equal x = helper x',
    '    where',
    '      helper : (y : A) → y ≡ y',
    '      helper y = refl',
    '  pub count : A → Bool',
    '  count _ = true',
  ].join('\n');
  const heads = readHeads(stripComments(text));
  assert.deepEqual(
    heads.map((head) => [head.line, head.name, head.exported]),
    [
      [3, 'equal', true],
      [7, 'helper', false],
    ],
  );
  assert.equal(heads[0].statement, '{A : Type 0} → (x : A) → x ≡ x');
});

test('a literal keeps its dashes and a line comment cannot start a block', () => {
  const text = ['value = "-- {- -}" -- {-', 'pub fact : True', 'fact = refl', '-- -}'];
  const source = stripComments(text.join('\n'));
  assert.equal(source.split('\n')[0].trimEnd(), 'value = "-- {- -}"');
  assert.deepEqual(readHeads(source).map((head) => head.line), [2]);
});

test('section-local references receive explicit arguments in consumer scope', () => {
  const heads = readHeads(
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
  const heads = readHeads(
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

test('a section keeps the lines that give notation to its parameters', () => {
  const [head] = readHeads(
    [
      'mod _ {ℓ} (m : Monoid {ℓ}) (◌⊕◌ : A → A → A) where',
      '  infixl 65 ◌+◌ ◌⊕◌',
      '  infix 50 ◌<◌',
      '  open m use',
      '    zero,',
      '    add as ◌+◌',
      '  pub shifts : (x : A) → x + zero ≡ x ⊕ zero',
      '  shifts x = refl',
    ].join('\n'),
  );
  assert.deepEqual(head.sections, [
    {
      binder: '{ℓ} (m : Monoid {ℓ}) (◌⊕◌ : A → A → A)',
      notation: ['infixl 65 ◌+◌ ◌⊕◌', 'open m use zero, add as ◌+◌'],
    },
  ]);
});

test('the public index prints decision procedures with their argument', () => {
  const card = readIndex('List').find(
    (shown) => shown.name === 'idx_of-le-length' && shown.kind === Kind.RATTLE,
  );
  assert.match(card?.statement ?? '', /idx_of dec a l ≤ length l$/);
});

test('a lemma keeps its import when only its section can state it', () => {
  const card = readIndex('Solver').find((shown) => shown.id === 'reals.Solver.Order.mul_cancel');

  assert.deepEqual(card?.imports, ['from reals.Solver.Order use mul_cancel']);
  assert.match(card.statement ?? '', /→ 𝟘 < c → a \* c ≤ b \* c → a ≤ b$/);
  assert.match('notice' in card ? `${card.notice}` : '', /as written inside its section/);
});

test('a lemma that no consumer can import says which modules are missing', () => {
  const card = readIndex('Rattle.core.specs').find(
    (shown) => shown.id === 'Rattle.core.specs.Lemmas.Unsafe.Memory.Slots.blanks_length',
  );

  assert.equal(card?.kind, Kind.RATTLE_PRIVATE);
  assert.match('notice' in card ? `${card.notice}` : '', /the module needs Rattle\.core\.types/);
});

test('public imports instantiate the parameters of a multiline module header', () => {
  const cards = importableFrom('std.M.Indexed', 'M');
  const card = cards.find((shown) => shown.name === 'out-hold');

  assert.equal(cards.length, 10);
  assert.equal(card?.id, 'std.M.Indexed.out-hold');
  assert.equal(card.imports?.[0], 'from std.M.Indexed S P next use out-hold');
  assert.equal(card.statement, '(i : I) (t : F M i) → out i (hold i t) ≡ t');
});

test('a re-export keeps the levels of the module and the lemma apart', () => {
  const card = readIndex('List').find((shown) => shown.id === 'std.List.Basic.Sublist-refl');

  assert.equal(card?.imports?.[0], 'from std.List.Sublist {ℓ} use refl');
  assert.equal(card.statement, "{ℓ'} {A : Type ℓ'} → (l : List A) → Sublist l l");
});

test('public imports supply instance parameters by name', () => {
  const cards = importableFrom('solver_examples.Casts', 'Casts');

  assert.equal(cards.length, 19);
  for (const { name, imports } of cards) {
    const expected = `from solver_examples.Casts {ℓ} {R = R} ⦃F = F⦄ use ${name}`;
    assert.equal(imports?.[0], expected);
  }
});

function importableFrom(module: string, area: string) {
  return readIndex(area).filter(
    (card) => 'module' in card && card.module === module && card.kind === Kind.RATTLE,
  );
}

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
  const [head] = readHeads(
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
