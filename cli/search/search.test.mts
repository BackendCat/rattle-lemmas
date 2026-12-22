import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type Answer,
  applicationsOf,
  isFamily,
  Kind,
  type Lemma,
  usesOf,
} from '../catalog/card.mts';
import { readAllCards } from '../catalog/read-index.mts';
import { MatchLabel } from '../show/output.mts';
import { createShow } from '../show/show.mts';
import { Match } from './match.mts';
import { createQuery, createSearch } from './search.mts';

const cards = readAllCards();
const query = createQuery(cards);
const search = createSearch(cards);

test('an area has its cards in the order of the full index', () => {
  const lists = readAllCards('List');

  assert.deepEqual(
    lists,
    cards.filter(({ area }) => area === 'List'),
  );
  assert.throws(() => readAllCards('../package'), /Unknown lemma area/);
});

test('a name finds the lemma under its public import', () => {
  const [hit] = query({ name: 'append_assoc' });
  assert.deepEqual(hit.imports, ['from std.List use append_assoc']);
  assert.equal(hit.checked, true);

  const [alias] = query({ name: 'std.List.Sublist.refl' });
  assert.equal(alias.id, 'std.List.Basic.Sublist-refl');
  assert.deepEqual(alias.publicRoute, { module: 'std.List.Sublist', name: 'refl' });
  assert.equal(createQuery([alias])({ name: 'refl' })[0].id, alias.id);
});

test('a private helper is found without an import', () => {
  const [hit] = query({
    name: 'Rattle.core.crate.proofs.Numbers.Elementary.Proofs.Lanes.Lists.is_found',
  });

  assert.equal(hit.kind, Kind.RATTLE_PRIVATE);
  assert.ok(!('imports' in hit));
});

test('lemmas with the same text about different definitions stay distinct', () => {
  const hits = query({ name: 'length-take' });
  const native = importedAs(hits, 'from native.List use length-take');
  const std = importedAs(hits, 'from std.List use length-take');

  assert.notEqual(native.fingerprint, std.fingerprint);
  assert.equal(query({ statement: std.statement!, names: std.names })[0].id, std.id);
  assert.equal(query({ fingerprint: native.fingerprint })[0].id, native.id);
});

test('a definition search returns at most five declarations', () => {
  const hits = query({ names: ['take', 'length'] });

  assert.equal(hits.length, 5);
  assert.ok(!hits.some(isFamily));
});

test('an empty or unknown query finds nothing', () => {
  assert.deepEqual(query({}), []);
  assert.deepEqual(query({ names: ['unmentioned_name'] }), []);
});

test('a proof with a public import precedes private proofs of the same statement', () => {
  for (const name of ['add-zero', 'lt_irrefl', 'mod-le']) {
    const imported = importedAs(cards, `from native.Nat use ${name}`);
    const hits = query({ fingerprint: imported.fingerprint });

    assert.equal(hits[0].id, imported.id);
    assert.ok(hits.some(({ kind }) => kind === Kind.RATTLE_PRIVATE));
  }
});

test('a tactic and an import of the same statement rank equally', () => {
  const tactic = cards.find((card) => card.kind === Kind.TACTIC)!;
  const { statement, names, fingerprint } = tactic;
  const library = cards.find((card) => card.kind === Kind.RATTLE_LEMMAS)!;
  const imported = { ...library, uses: usesOf(tactic), names, statement, fingerprint };

  for (const pair of [
    [tactic, imported],
    [imported, tactic],
  ]) {
    const [first] = createQuery(pair)({ statement, names });
    assert.equal(first.id, pair[0].id);
  }
});

test('the fingerprint of a tactic finds that tactic', () => {
  for (const { id, fingerprint } of cards.filter(({ kind }) => kind === Kind.TACTIC)) {
    assert.equal(query({ fingerprint })[0].id, id);
  }
});

test('goals find the same proofs in ASCII and in AnTT spelling', () => {
  for (const [ascii, antt, id] of [
    [
      '(a b : Bool) -> a && b = true -> b = true',
      '(a b : Bool) → a && b ≡ true → b ≡ true',
      'tactic.and-right',
    ],
    ['(a b : Nat) -> a<=b -> b>=a', '(a b : ℕ) → a ≤ b → b ≥ a', undefined],
    [
      '(bs : List A) -> length (reverse bs) = length bs',
      '(bs : List A) → length (reverse bs) ≡ length bs',
      'native.List.length-reverse',
    ],
  ] as const) {
    const hits = query({ statement: ascii });

    assert.deepEqual(hits, query({ statement: antt }));
    if (id) {
      assert.equal(hits[0].id, id);
    }
  }
});

test('a bound variable is not the definition of the same name', () => {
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
    const { results, message } = search({ statement });

    assert.deepEqual(results, [], statement);
    assert.match(message!, /nothing in the index/i);
  }
});

test('a definition counts where it is free, also next to a variable of the same name', () => {
  const { results } = search({ statement: 'frobnicate length ≡ quux' });
  assert.equal(results[0].match, MatchLabel.USES);

  for (const statement of [
    'frobnicate f xs length ≡ quux',
    'frobnicate (λ length. length) length ≡ quux',
    'let length = length in frobnicate length ≡ quux',
  ]) {
    assert.deepEqual(search({ statement }).results, results);
  }
});

test('operators alone find nothing', () => {
  const { results, message } = search({ statement: '(f : Foo) → frobnicate f ≡ quux' });
  assert.deepEqual(results, []);
  assert.match(message!, /nothing in the index/i);

  assert.deepEqual(search({ names: ['≡', '→', '++', '&&', 'Type', ':', '(', '◌+◌'] }).results, []);
  for (const name of ['.', '-', '=', '≡', 'std.Path.◌≡◌']) {
    assert.deepEqual(search({ name }).results, []);
  }
});

test('each way of asking labels its first result', () => {
  for (const [asked, label] of [
    [{ names: ['length', 'take'] }, MatchLabel.USES],
    [{ name: 'length-take' }, MatchLabel.NAME],
    [{ statement: '(a b : Bool) -> a && b = true -> b = true' }, MatchLabel.SAME],
    [{ statement: 'frobnicate π ≡ quux' }, MatchLabel.USES],
  ] as const) {
    assert.equal(search(asked).results[0].match, label);
  }
});

test('a Rattle lemma is checked when a checked proof imports it', () => {
  const proofs = cards.flatMap((card): Answer[] =>
    card.kind === Kind.TACTIC ? [card] : applicationsOf(card),
  );
  const exercised = new Set(proofs.flatMap(({ imports }) => imports));
  assert.ok(exercised.has('from native.List use drop-take'));

  for (const card of cards) {
    if (card.kind !== Kind.RATTLE || isFamily(card)) continue;
    assert.equal(card.checked, exercised.has(card.imports[0]), card.id);
  }
});

test('a qualified definition finds only the statements that use that definition', () => {
  const ids = ['std.Option.some-get', 'std.List.get_elem-eq-get_elem?-get'];

  assert.deepEqual(idsOf(query({ names: ['std.Option.get'] })), ids);
  assert.deepEqual(idsOf(query({ statement: 'frobnicate std.Option.get = quux' })), ids);
  assert.deepEqual(query({ names: ['unknown.Option.get'] }), []);
  assert.ok(query({ names: ['get'] }).length > 1);
});

test('a re-export finds the definition, the same name in another module does not', () => {
  const sample = cards.find((card) => usesOf(card).includes('std.List.Defs.length'))!;
  const querySample = createQuery([sample]);

  assert.equal(querySample({ names: ['std.List.length'] })[0].id, sample.id);
  assert.deepEqual(querySample({ names: ['native.List.length'] }), []);
  assert.deepEqual(querySample({ names: ['native.List.length', 'unrelated'] }), []);
});

test('a re-export can have another name than the definition', () => {
  const sample = { ...cards[0], uses: ['RattleOwnership.Formula.Binders.ftruth'] };
  const querySample = createQuery([sample]);

  assert.equal(querySample({ names: ['Rattle.core.specs.fact'] })[0].id, sample.id);
});

test('a goal with a qualified definition finds only statements that use it', () => {
  const hits = query({ statement: 'frobnicate native.List.length = quux' });

  assert.equal(hits[0].match, Match.NAMES);
  for (const hit of hits) {
    assert.ok(usesOf(hit.application ?? hit).includes('native.List.length'), hit.id);
  }
});

test('show and find resolve module imports in the declaring file', () => {
  const show = createShow(cards);
  for (const [id, written, definition] of [
    ['std.List.get_or-eq-get_elem?-get_or', 'Option.get_or', 'std.Option.get_or'],
    ['std.Sorted.row_get-put', 'One.Row', 'std.Former.Row'],
  ]) {
    const card = cards.find((candidate) => candidate.id === id)!;
    const { uses } = show(id)!;

    assert.ok(card.names.includes(written));
    assert.ok(uses.includes(definition));
    assert.ok(!uses.includes(written));
    assert.equal(createQuery([card])({ names: [definition] })[0].id, id);
  }
});

test('zero is found as a definition, although goals write it as 0', () => {
  for (const [definition, id] of [
    ['std.Nat.zero', 'std.List.take_d-zero'],
    ['Prim.Native.Nat.zero', 'native.Bridge.no_suc-le-zero'],
  ]) {
    const card = cards.find((candidate) => candidate.id === id)!;
    const queryCard = createQuery([card]);

    assert.equal(queryCard({ names: [definition] })[0].id, id);
    assert.equal(queryCard({ names: ['zero'] })[0].id, id);
  }
});

test('the reply names the requested definitions that no result uses', () => {
  for (const [names, absent] of [
    [['native.List.length', 'native.List.take'], undefined],
    [['std.List.length', 'std.List.take'], undefined],
    [['native.List.length', 'std.Path.≡'], undefined],
    [['native.List.length', 'leng'], 'leng'],
    [['std.List.length', 'std.List.take', 'unknown.List.take'], 'unknown.List.take'],
  ] as const) {
    const { results, message } = search({ names });

    assert.ok(results.length > 0);
    assert.equal(message, absent && `None of these statements contains "${absent}".`);
  }
});

test('an operator with its module gets advice for operators', () => {
  assert.match(search({ names: ['std.Path.≡'] }).message!, /operator/);
});

function idsOf(hits: readonly Lemma[]): string[] {
  return hits.map(({ id }) => id);
}

function importedAs(candidates: readonly Lemma[], line: string): Lemma {
  const card = candidates.find(({ imports }) => imports?.[0] === line);
  assert.ok(card, line);
  return card;
}
