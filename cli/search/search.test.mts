import assert from 'node:assert/strict';
import test from 'node:test';
import { disambiguate, Kind } from '../catalog/card.mts';
import { readAllCards } from '../catalog/read-index.mts';
import { usesOf } from '../show/output.mts';
import { createShow } from '../show/show.mts';
import { createQuery, createSearch } from './search.mts';
import { describe } from './shape.mts';

const cards = readAllCards();
const query = createQuery(cards);

test('an area can be searched alone in the same order as the full index', () => {
  const list = readAllCards('List');
  assert.deepEqual(
    list,
    cards.filter((c) => c.area === 'List'),
  );
  assert.equal(
    createQuery(list)({ name: 'append_assoc' })[0].imports?.[0],
    'from std.List use append_assoc',
  );
  assert.throws(() => readAllCards('../package'), /Unknown lemma area/);
});

test('lookup by name follows re-exports and respects proof visibility', () => {
  const [found] = query({ name: 'append_assoc' });
  assert.equal(found.imports?.[0], 'from std.List use append_assoc');
  assert.equal(found.checked, true);
  const [hidden] = query({
    name: 'Rattle.core.crate.proofs.Numbers.Elementary.Proofs.Lanes.Lists.is_found',
  });
  assert.equal(hidden.kind, 'rattle-private');
  assert.ok(!('imports' in hidden));
});

test('different definitions stay distinct and an exact fingerprint wins', () => {
  const found = query({ name: 'length-take' });
  const native = found.find((c) => c.imports?.[0] === 'from native.List use length-take')!;
  const std = found.find((c) => c.imports?.[0] === 'from std.List use length-take')!;
  assert.notEqual(native.fingerprint, std.fingerprint);
  assert.equal(query({ statement: std.statement!, names: std.names })[0].id, std.id);
  assert.equal(query({ fingerprint: native.fingerprint })[0].id, native.id);
});

test('parenthesized premises survive binder removal', () => {
  const a = describe('(x y : A) \u2192 (x \u2261 y) \u2192 f x \u2261 f y');
  const b = describe('{i : B} \u2192 (j : B) \u2192 i \u2261 j \u2192 f i \u2261 f j');
  assert.equal(a.pattern, b.pattern);
  assert.notEqual(a.pattern, describe('(x y : A) \u2192 f x \u2261 f y').pattern);
});

test('only real candidates are ranked and results are bounded', () => {
  const found = query({ names: ['take', 'length'] });
  assert.equal(found.length, 5);
  assert.ok(found.every((c) => !('declaration' in c)));
  assert.deepEqual(query({ names: ['unmentioned_name'] }), []);
  assert.deepEqual(query({}), []);
  assert.equal(
    query({ statement: '(bs : List A) \u2192 length (reverse bs) \u2261 length bs' })[0].name,
    'length-reverse',
  );
});

test('Path and implications of equivalences share the corresponding shape', () => {
  const eq = describe('(a b : A) \u2192 a \u2261 b');
  assert.equal(describe('(x y : A) \u2192 Path A x y').pattern, eq.pattern);
  const iff = describe('(p q : Bool) \u2192 (p \u2261 true) \u2194 (q \u2261 false)');
  const reverse = describe('(a b : Bool) \u2192 b \u2261 false \u2192 a \u2261 true');
  assert.ok(iff.equivalent.includes(reverse.symmetric));
});

test('public aliases resolve to one card and separate proofs prefer a public route', () => {
  const [alias] = query({ name: 'std.List.Sublist.refl' });
  assert.equal(alias.name, 'Sublist-refl');
  assert.deepEqual(alias.publicRoute, { module: 'std.List.Sublist', name: 'refl' });
  assert.equal('module' in alias && alias.module, 'std.List.Basic');
  assert.equal(createQuery([alias])({ name: 'refl' })[0].id, alias.id);
  assert.equal(query({ name: 'std.List.append_assoc' })[0].id, 'std.List.Basic.append_assoc');
  for (const name of ['add-zero', 'lt_irrefl', 'mod-le']) {
    const target = cards.find((c) => c.imports?.[0] === `from native.Nat use ${name}`)!;
    const answers = query({ fingerprint: target.fingerprint });
    assert.equal(answers[0].id, target.id);
    assert.ok(answers.some((c) => c.kind === Kind.RATTLE_PRIVATE));
  }
});

test('reordering independent premises preserves argument relations', () => {
  const first = describe('(x y : A) \u2192 P x \u2192 Q y \u2192 f x y');
  const second = describe('(y x : A) \u2192 Q y \u2192 P x \u2192 f x y');
  assert.equal(first.reordered, second.reordered);
});

test('a tactic has the same route rank as an import and wins on its own fingerprint', () => {
  const tactic = cards.find((c) => c.kind === Kind.TACTIC)!;
  const imported = cards.find((c) => 'family' in c)!;
  const tied = {
    ...imported,
    uses: usesOf(tactic),
    names: tactic.names,
    statement: tactic.statement,
    fingerprint: tactic.fingerprint,
  };
  const goal = { statement: tactic.statement, names: tactic.names };
  for (const pair of [
    [tactic, tied],
    [tied, tactic],
  ]) {
    assert.equal(createQuery(pair)(goal)[0].id, pair[0].id);
  }
  for (const card of cards.filter((c) => c.kind === Kind.TACTIC)) {
    assert.equal(query({ fingerprint: card.fingerprint })[0].id, card.id);
  }
});

test('ASCII statements retrieve the same proofs as AnTT', () => {
  const ascii = '(a b : Bool) -> a && b = true -> b = true';
  const unicode = '(a b : Bool) → a && b ≡ true → b ≡ true';
  assert.equal(query({ statement: ascii })[0].kind, 'tactic');
  assert.deepEqual(query({ statement: ascii }), query({ statement: unicode }));
  assert.deepEqual(
    query({ statement: '(a b : Nat) -> a<=b -> b>=a' }),
    query({ statement: '(a b : ℕ) → a ≤ b → b ≥ a' }),
  );
});

test('aliases preserve identifier boundaries and implicit arguments', async () => {
  const { normalizeQuery, transliterate } = await import('../query/spelling.mts');
  assert.equal(normalizeQuery('forall (x : Nat) -> x::xs /= ys'), '∀ (x : ℕ) → x ∷ xs ≢ ys');
  assert.equal(
    normalizeQuery('map (\\x. x) xs = f {A = Nat} native.Nat.add-zero'),
    'map (λ x. x) xs ≡ f {A = ℕ} native.Nat.add-zero',
  );
  assert.equal(normalizeQuery(transliterate('a ≤ b → ¬ p ⊎ ⊥')), 'a ≤ b → ¬ p ⊎ ⊥');
});

test('statement overlap needs a free, known definition', () => {
  const search = createSearch(cards);
  for (const statement of [
    'frobnicate f = quux',
    'frobnicate x ≡ quux',
    'frobnicate xs ≡ quux',
    '(length : Foo) → frobnicate length ≡ quux',
    '{length take : Foo} → frobnicate length take ≡ quux',
    'frobnicate (λ length take. take length) ≡ quux',
    'frobnicate (\\length. length) = quux',
    'frobnicate (λlength. length) ≡ quux',
    'frobnicate (λlength.length length) ≡ quux',
    'frobnicate (\\length -> length) = quux',
    'frobnicate (λ {length}. length) ≡ quux',
    'frobnicate (λ {length} take. take length) ≡ quux',
    'frobnicate (λ length (take : Foo). take length) ≡ quux',
    'frobnicate (λ (length : Foo) take. take length) ≡ quux',
    '{length} {take} → frobnicate length take ≡ quux',
    'let length = f in frobnicate length ≡ quux',
    'forall length, frobnicate length = quux',
    'frobnicate (λ item. item.length) ≡ quux',
    'frobnicate unknown.length ≡ quux',
  ]) {
    const result = search({ statement });
    assert.equal(result.results.length, 0, statement);
    assert.match(result.message!, /nothing in the index/i);
  }
  const known = search({ statement: 'frobnicate length ≡ quux' }).results;
  assert.equal(known[0].match, 'uses');
  assert.equal(search({ statement: 'frobnicate π ≡ quux' }).results[0].match, 'uses');
  for (const statement of [
    'frobnicate f xs length \u2261 quux',
    'frobnicate (λ length. length) length ≡ quux',
    'let length = length in frobnicate length ≡ quux',
  ]) {
    assert.deepEqual(search({ statement }).results, known);
  }
});

test('operator-only overlap is weak and separated from confident matches', () => {
  const search = createSearch(cards);
  const weak = search({ statement: '(f : Foo) → frobnicate f ≡ quux' });
  assert.deepEqual(weak.results, []);
  assert.match(weak.message!, /nothing in the index/i);
  assert.ok(!('closest' in weak));
  assert.deepEqual(search({ names: ['≡', '→', '++', '&&', 'Type', ':', '(', '◌+◌'] }).results, []);
  for (const name of ['.', '-', '=', '≡', 'std.Path.◌≡◌']) {
    assert.deepEqual(search({ name }).results, []);
  }
  const [named] = search({ names: ['length', 'take'] }).results;
  assert.equal(named.match, 'uses');
  assert.ok(!('score' in named));
  assert.equal(search({ name: 'length-take' }).results[0].match, 'name');
  assert.equal(
    search({ statement: '(a b : Bool) -> a && b = true -> b = true' }).results[0].match,
    'same',
  );
});

test('upstream status follows exact imports exercised by accepted lines', () => {
  const imports = new Set(
    cards.flatMap((card) =>
      card.kind === Kind.TACTIC
        ? card.imports
        : 'applications' in card
          ? (card.applications?.flatMap((a) => a.imports) ?? [])
          : [],
    ),
  );
  assert.ok(imports.has('from native.List use drop-take'));
  for (const card of cards) {
    if (card.kind !== Kind.RATTLE || 'witness' in card) continue;
    assert.equal(card.checked, imports.has(card.imports[0]), card.id);
  }
  assert.equal(query({ name: 'native.List.drop-take' })[0].checked, true);
  assert.ok(cards.some((c) => c.kind === Kind.LINK_ONLY));
});

test('upstream ids are unique across line changes and duplicate names', () => {
  assert.equal(new Set(cards.map((c) => c.id)).size, cards.length);
  const named = cards.filter((c) => 'path' in c);
  const shifted = named.map((c) => ({
    id: `${c.module}.${c.name}`,
    fingerprint: c.fingerprint,
    line: 'line' in c ? c.line + 100 : undefined,
  }));
  disambiguate(shifted);
  assert.deepEqual(
    shifted.map((c) => c.id),
    named.map((c) => c.id),
  );
  assert.ok(named.some((c) => c.id === 'native.List.drop-take'));
});

test('a qualified use requires the actual definition or its re-export', () => {
  const get = 'std.Option.get';
  assert.deepEqual(
    query({ names: [get] }).map((c) => c.id),
    ['std.Option.some-get', 'std.List.get_elem-eq-get_elem?-get'],
  );
  assert.deepEqual(query({ names: ['unknown.Option.get'] }), []);
  assert.ok(query({ names: ['get'] }).length > 1);
  const sample = cards.find((c) => usesOf(c).includes('std.List.Defs.length'))!;
  const alias = createQuery([sample]);
  assert.equal(alias({ names: ['std.List.length'] })[0].id, sample.id);
  assert.deepEqual(alias({ names: ['native.List.length'] }), []);
  assert.deepEqual(alias({ names: ['native.List.length', 'unrelated'] }), []);
  const renamed = createQuery([{ ...sample, uses: ['RattleOwnership.Formula.Binders.ftruth'] }]);
  assert.equal(renamed({ names: ['Rattle.core.specs.fact'] })[0].id, sample.id);
});

test('a goal cannot claim a shared qualified definition by short name alone', () => {
  const hits = query({ statement: 'frobnicate std.Option.get = quux' });
  assert.deepEqual(
    hits.map((c) => c.id),
    ['std.Option.some-get', 'std.List.get_elem-eq-get_elem?-get'],
  );
  assert.equal(hits[0].match, 'names');
  const native = query({ statement: 'frobnicate native.List.length = quux' });
  assert.ok(native.length);
  for (const hit of native) {
    assert.ok(usesOf(hit.application ?? hit).includes('native.List.length'), hit.id);
  }
});

test('show and find resolve module imports in the declaring file', () => {
  const show = createShow(cards);
  for (const [id, written, definition] of [
    ['std.List.get_or-eq-get_elem?-get_or', 'Option.get_or', 'std.Option.get_or'],
    ['std.Sorted.row_get-put', 'One.Row', 'std.Former.Row'],
  ]) {
    const card = cards.find((c) => c.id === id)!;
    assert.ok(card.names.includes(written));
    assert.ok(show(id)!.uses.includes(definition));
    assert.ok(!show(id)!.uses.includes(written));
    assert.equal(createQuery([card])({ names: [definition] })[0]?.id, id);
  }
});

test('definition searches recognize zero before normalization', () => {
  for (const [definition, id] of [
    ['std.Nat.zero', 'std.List.take_d-zero'],
    ['Prim.Native.Nat.zero', 'native.Bridge.no_suc-le-zero'],
  ]) {
    const card = cards.find((c) => c.id === id);
    assert.ok(card, id);
    const lookup = createSearch([card]);
    for (const name of [definition, definition.split('.').at(-1)!]) {
      assert.equal(lookup({ names: [name] }).results[0]?.id, id, name);
    }
  }
  assert.match(createSearch(cards)({ names: ['std.Path.\u2261'] }).message!, /operator/);
});

test('definition advice follows shown hits, including qualified terms and re-exports', () => {
  const search = createSearch(cards);
  assert.equal(
    search({ names: ['native.List.length', 'leng'] }).message,
    'None of these statements contains "leng".',
  );
  assert.equal(search({ names: ['native.List.length', 'std.Path.\u2261'] }).message, undefined);
  for (const names of [
    ['native.List.length', 'native.List.take'],
    ['std.List.length', 'std.List.take'],
  ]) {
    const result = search({ names });
    assert.ok(result.results.length);
    assert.equal(result.message, undefined);
    assert.equal(
      search({ names: [...names, 'unknown.List.take'] }).message,
      'None of these statements contains "unknown.List.take".',
    );
  }
});
