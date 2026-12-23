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
import { QueryMode } from '../query/query.mts';
import { createShow } from '../show/show.mts';
import { Match } from './match.mts';
import { MatchLabel } from './result.mts';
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
  const [hit] = query({ mode: QueryMode.NAME, name: 'append_assoc' });
  assert.deepEqual(hit.imports, ['from std.List use append_assoc']);
  assert.equal(hit.checked, true);

  const [alias] = query({ mode: QueryMode.NAME, name: 'std.List.Sublist.refl' });
  assert.equal(alias.id, 'std.List.Basic.Sublist-refl');
  assert.deepEqual(alias.publicRoute, { module: 'std.List.Sublist', name: 'refl' });
  assert.equal(createQuery([alias])({ mode: QueryMode.NAME, name: 'refl' })[0].id, alias.id);
});

test('a private helper is found without an import', () => {
  const [hit] = query({
    mode: QueryMode.NAME,
    name: 'Rattle.core.crate.proofs.Numbers.Elementary.Proofs.Lanes.Lists.is_found',
  });

  assert.equal(hit.kind, Kind.RATTLE_PRIVATE);
  assert.ok(!('imports' in hit));
});

test('lemmas with the same text about different definitions stay distinct', () => {
  const hits = query({ mode: QueryMode.NAME, name: 'length-take' });
  const native = importedAs(hits, 'from native.List use length-take');
  const std = importedAs(hits, 'from std.List use length-take');

  assert.notEqual(native.fingerprint, std.fingerprint);
  assert.equal(
    query({ mode: QueryMode.GOAL, statement: std.statement!, names: std.names })[0].id,
    std.id,
  );
  assert.equal(query({ mode: QueryMode.GOAL, fingerprint: native.fingerprint })[0].id, native.id);
});

test('a definition search returns at most five declarations', () => {
  const hits = query({ mode: QueryMode.USES, names: ['take', 'length'] });

  assert.equal(hits.length, 5);
  assert.ok(!hits.some(isFamily));
});

test('an empty or unknown query finds nothing', () => {
  assert.deepEqual(query({ mode: QueryMode.USES, names: [] }), []);
  assert.deepEqual(query({ mode: QueryMode.USES, names: ['unmentioned_name'] }), []);
});

test('a proof with a public import precedes private proofs of the same statement', () => {
  for (const name of ['add-zero', 'lt_irrefl', 'mod-le']) {
    const imported = importedAs(cards, `from native.Nat use ${name}`);
    const hits = query({ mode: QueryMode.GOAL, fingerprint: imported.fingerprint });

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
    const [first] = createQuery(pair)({ mode: QueryMode.GOAL, statement, names });
    assert.equal(first.id, pair[0].id);
  }
});

test('the fingerprint of a tactic finds that tactic', () => {
  for (const { id, fingerprint } of cards.filter(({ kind }) => kind === Kind.TACTIC)) {
    assert.equal(query({ mode: QueryMode.GOAL, fingerprint })[0].id, id);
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
    const hits = query({ mode: QueryMode.GOAL, statement: ascii });

    assert.deepEqual(hits, query({ mode: QueryMode.GOAL, statement: antt }));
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
    const { results, message } = search({ mode: QueryMode.GOAL, statement });

    assert.deepEqual(results, [], statement);
    assert.match(message!, /nothing in the index/i);
  }
});

test('a definition counts where it is free, also next to a variable of the same name', () => {
  const { results } = search({ mode: QueryMode.GOAL, statement: 'frobnicate length ≡ quux' });
  assert.equal(results[0].match, MatchLabel.USES);

  for (const statement of [
    'frobnicate f xs length ≡ quux',
    'frobnicate (λ length. length) length ≡ quux',
    'let length = length in frobnicate length ≡ quux',
  ]) {
    assert.deepEqual(search({ mode: QueryMode.GOAL, statement }).results, results);
  }
});

test('operators alone find nothing', () => {
  const { results, message } = search({
    mode: QueryMode.GOAL,
    statement: '(f : Foo) → frobnicate f ≡ quux',
  });
  assert.deepEqual(results, []);
  assert.match(message!, /nothing in the index/i);

  assert.deepEqual(
    search({ mode: QueryMode.USES, names: ['≡', '→', '++', '&&', 'Type', ':', '(', '◌+◌'] })
      .results,
    [],
  );
  for (const name of ['.', '-', '=', '≡', 'std.Path.◌≡◌']) {
    assert.deepEqual(search({ mode: QueryMode.NAME, name }).results, []);
  }
});

test('each way of asking labels its first result', () => {
  for (const [asked, label] of [
    [{ mode: QueryMode.USES, names: ['length', 'take'] }, MatchLabel.USES],
    [{ mode: QueryMode.NAME, name: 'length-take' }, MatchLabel.NAME],
    [
      { mode: QueryMode.GOAL, statement: '(a b : Bool) -> a && b = true -> b = true' },
      MatchLabel.SAME,
    ],
    [{ mode: QueryMode.GOAL, statement: 'frobnicate π ≡ quux' }, MatchLabel.USES],
  ] as const) {
    assert.equal(search(asked).results[0].match, label);
  }
});

test('a reply counts the lemmas left out that match as well as the last one shown', () => {
  const goal = { mode: QueryMode.GOAL, statement: 'neg (neg a) ≡ a' };
  const name = { mode: QueryMode.NAME, name: 'neg-neg' };
  const namesakes = cards.filter((card) => card.name === 'neg-neg');
  const five = namesakes.slice(0, 5);
  const worse = cards.find(({ id }) => id === 'native.Int.Ring.add_comm')!;
  assert.equal(namesakes.length, 7);

  for (const query of [goal, name]) {
    assert.equal(createSearch(namesakes)(query).equalMatchesNotShown, 2);
    assert.ok(!('equalMatchesNotShown' in createSearch(five)(query)));
    assert.ok(!('equalMatchesNotShown' in createSearch([...five, worse])(query)));
  }
});

test('a goal without spaces finds a lemma with a qualified name', () => {
  const { results } = search({ mode: QueryMode.GOAL, statement: 'n<=Nat.suc n' });

  assert.ok(results.some(({ id }) => id === 'native.Nat.le-suc'));
});

test('numbers and operators do not push back the lemmas that use every definition', () => {
  const expected = idsOf(query({ mode: QueryMode.USES, names: ['map', 'nth'] }));

  for (const extra of ['0', '+', '0x80', '0x1_0101']) {
    const names = ['map', 'nth', extra];
    assert.deepEqual(idsOf(query({ mode: QueryMode.USES, names })), expected);
  }
});

test('a number alone is not taken for a misspelled definition', () => {
  for (const number of ['0', '0xdfff', '0x1_0101']) {
    const { message } = search({ mode: QueryMode.USES, names: [number] });
    assert.match(message!, /search for a definition/);
  }
});

test('variables may begin with Nat in a goal without spaces', () => {
  for (const [statement, id] of [
    ['(m Nat-x : Nat)->m=Nat-x->Nat-x=m', 'std.Path.sym'],
    ['(Nat₁ : Nat)->Nat₁ + 0=Nat₁', 'native.Nat.add-zero'],
  ]) {
    const { results } = search({ mode: QueryMode.GOAL, statement });
    assert.ok(
      results.some((result) => result.id === id),
      id,
    );
  }
});

test('an operator with a suffix is not taken for a misspelled definition', () => {
  for (const operator of ['*ℕ', '*Nat', '∷ᴸ', '[]ᴸ']) {
    const alone = search({ mode: QueryMode.USES, names: [operator] });
    const listed = search({ mode: QueryMode.USES, names: ['length', operator] });

    assert.match(alone.message!, /operands of the operator/);
    assert.equal(listed.message, undefined);
  }
  assert.match(search({ mode: QueryMode.GOAL, statement: '≤ℕ' }).message!, /operands/);
  assert.ok(search({ mode: QueryMode.USES, names: ['*ℤ'] }).results.length > 0);
});

test('lemmas that only share words with the query are not counted', () => {
  for (const query of [
    { mode: QueryMode.USES, names: ['length'] },
    { mode: QueryMode.NAME, name: 'length-' },
    { mode: QueryMode.GOAL, statement: 'frobnicate length ≡ quux' },
  ]) {
    const reply = search(query);

    assert.equal(reply.results.length, 5);
    assert.ok(!('equalMatchesNotShown' in reply));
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

  assert.deepEqual(idsOf(query({ mode: QueryMode.USES, names: ['std.Option.get'] })), ids);
  assert.deepEqual(
    idsOf(query({ mode: QueryMode.GOAL, statement: 'frobnicate std.Option.get = quux' })),
    ids,
  );
  assert.deepEqual(query({ mode: QueryMode.USES, names: ['unknown.Option.get'] }), []);
  assert.ok(query({ mode: QueryMode.USES, names: ['get'] }).length > 1);
});

test('a re-export finds the definition, the same name in another module does not', () => {
  const sample = cards.find((card) => usesOf(card).includes('std.List.Defs.length'))!;
  const querySample = createQuery([sample]);

  assert.equal(querySample({ mode: QueryMode.USES, names: ['std.List.length'] })[0].id, sample.id);
  assert.deepEqual(querySample({ mode: QueryMode.USES, names: ['native.List.length'] }), []);
  assert.deepEqual(
    querySample({ mode: QueryMode.USES, names: ['native.List.length', 'unrelated'] }),
    [],
  );
});

test('a re-export can have another name than the definition', () => {
  const sample = { ...cards[0], uses: ['RattleOwnership.Formula.Binders.ftruth'] };
  const querySample = createQuery([sample]);

  assert.equal(
    querySample({ mode: QueryMode.USES, names: ['Rattle.core.specs.fact'] })[0].id,
    sample.id,
  );
});

test('a goal with a qualified definition finds only statements that use it', () => {
  const hits = query({ mode: QueryMode.GOAL, statement: 'frobnicate native.List.length = quux' });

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
    assert.equal(createQuery([card])({ mode: QueryMode.USES, names: [definition] })[0].id, id);
  }
});

test('zero is found as a definition, although goals write it as 0', () => {
  for (const [definition, id] of [
    ['std.Nat.zero', 'std.List.take_d-zero'],
    ['Prim.Native.Nat.zero', 'native.Bridge.no_suc-le-zero'],
  ]) {
    const card = cards.find((candidate) => candidate.id === id)!;
    const queryCard = createQuery([card]);

    assert.equal(queryCard({ mode: QueryMode.USES, names: [definition] })[0].id, id);
    assert.equal(queryCard({ mode: QueryMode.USES, names: ['zero'] })[0].id, id);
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
    const { results, message } = search({ mode: QueryMode.USES, names });

    assert.ok(results.length > 0);
    assert.equal(message, absent && `None of these statements contains "${absent}".`);
  }
});

test('an operator with its module gets advice for operators', () => {
  assert.match(search({ mode: QueryMode.USES, names: ['std.Path.≡'] }).message!, /operator/);
});

function idsOf(hits: readonly Lemma[]): string[] {
  return hits.map(({ id }) => id);
}

function importedAs(candidates: readonly Lemma[], line: string): Lemma {
  const card = candidates.find(({ imports }) => imports?.[0] === line);
  assert.ok(card, line);
  return card;
}
