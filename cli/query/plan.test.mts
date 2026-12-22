import assert from 'node:assert/strict';
import test from 'node:test';
import { record } from '../../scripts/checks/results.mts';
import { Kind } from '../catalog/card.mts';
import { readIndex } from '../catalog/read-index.mts';
import { createSearch } from '../search/search.mts';
import { createPlanner, searchError } from './plan.mts';

const cards = readIndex();
const plan = createPlanner(cards);
const search = createSearch(cards);

test('every visible id and lemma name is a first result', () => {
  let passed = 0;
  for (const { id, name } of cards) {
    for (const text of [id, name]) assert.equal(searchError(text), undefined, text);
    const first = search(plan(id)).results[0];
    assert.equal(first?.evidence?.id ?? first?.id, id, id);
    const hit = name === id ? first : search(plan(name)).results[0];
    assert.equal(hit?.evidence?.id ?? hit?.name, name, name);
    passed++;
  }
  record('planner', { total: cards.length, passed });
});

test('recognize pasted goals, overrides and definitions', () => {
  for (const statement of [
    'a = b',
    'a <= b',
    'x && y',
    'a + b',
    'x -> y',
    'a+b=b+a',
    '(xs : List A) -> length (reverse xs) = length xs',
  ]) {
    assert.deepEqual(plan(statement), { statement });
  }
  assert.equal(search(plan('length (reverse xs)')).results[0].id, 'native.List.length-reverse');
  assert.deepEqual(plan('reverse', 'uses'), { names: ['reverse'] });
  assert.deepEqual(plan('Sublist l (insert dec a l)', 'goal'), {
    statement: 'Sublist l (insert dec a l)',
  });
  assert.deepEqual(plan('length'), { names: ['length'] });
  assert.deepEqual(plan('length take'), { names: ['length', 'take'] });
  assert.deepEqual(plan('std.List.append_assoc'), { name: 'std.List.append_assoc' });
  assert.deepEqual(plan('replicate_next'), { name: 'replicate_next' });
});

test('empty results suggest a specific next query', () => {
  const lookup = createSearch(
    cards.map((c) =>
      c.kind === Kind.RATTLE_LEMMAS && c.family === 'family.51'
        ? { ...c, name: 'drop_take_swap' }
        : c,
    ),
  );
  for (const [text, hint] of [
    ['drop-take-swap', /drop_take_swap/],
    ['lenght-reverse', /length-reverse/],
    ['drop_take_swp', /drop_take_swap/],
    ['+', /operator/i],
    ['frobnicate x = quux', /definition/i],
    ['does frobnicate commute with shuffle', /AnTT/],
  ] as const) {
    const result = lookup(plan(text));
    assert.deepEqual(result.results, []);
    assert.match(result.message!, hint);
  }
});

test('hidden and family hits point to their checked registry import', () => {
  for (const card of cards) {
    if (card.kind !== Kind.RATTLE_LEMMAS) continue;
    const expected = { id: card.id, imports: card.imports };
    const row = search({ name: card.family }).results[0];
    assert.equal(row.id, card.id);
    assert.deepEqual(row.imports, card.imports);
    if (card.copiedFrom) {
      assert.deepEqual(search({ name: card.copiedFrom }).results[0].instead, expected);
    }
  }
  const copy = cards.find((c) => c.kind === Kind.RATTLE_LEMMAS && c.copiedFrom);
  assert.ok(copy && copy.kind === Kind.RATTLE_LEMMAS);
  const hidden = cards.find((c) => c.id === copy.copiedFrom)!;
  for (const changed of [
    { ...copy, checked: false },
    { ...copy, fingerprint: 'different' },
  ]) {
    const lookup = createSearch([changed, hidden]);
    assert.equal(lookup({ name: hidden.id }).results[0].instead, undefined);
  }
});

test('bare goals, hypotheses, declarations and comments', () => {
  for (const [goal, expected] of [
    ['xs ++ [] == xs', 'std.List.Basic.append-nil'],
    ['x + 0 = x', 'native.Nat.add-zero'],
    ['0 + n \u2261 n', 'native.Nat.zero-add'],
    ['probe : (x : Nat) -> x + 0 = x\nprobe x = ?', 'native.Nat.add-zero'],
    ['(x : Nat) -> x + 0 = x\nprobe = ?', 'native.Nat.add-zero'],
    ['x + {- note {- nested -} -} 0 = x -- stuck', 'native.Nat.add-zero'],
    ['drop a (take (a + b) xs) = take b (drop a xs)', 'rattle_lemmas.Slice.drop_take_swap'],
    ['a b : Bool\nhb : b = true\nha : a = true\n--------\na && b = true', 'tactic.and-both'],
  ]) {
    assert.ok(
      search(plan(goal)).results.some((hit) => hit.id === expected),
      goal,
    );
  }
  for (const text of [
    'This is not a goal',
    'src/Lib.antt:4:11: `_` was not determined',
    'I cannot prove this',
  ]) {
    const reply = search(plan(text));
    assert.deepEqual(reply.results, []);
    assert.equal(reply.message, 'Paste only the AnTT goal.');
  }
});

// Excerpts from antt check --goals on unsolved and ill-typed proofs.
test('checker messages, holes and metas', () => {
  const cases = [
    [
      'src/Lib.antt:6:11: TypeMismatch: expected type `x + 0 \u2261 x`, but this has type `x + 0 \u2261 x + 0`',
      'native.Nat.add-zero',
    ],
    [
      'src/Lib.antt:8:12: unsolved ?0 in `empty`: `_` was not determined\n' +
        '  to decide it, write: a term of type `xs ++ [] \u2261 xs` in place of `_`',
      'std.List.Basic.append-nil',
    ],
    [
      'src/Lib.antt:10:14: unsolved ?0 in `split`: `_` was not determined\n' +
        '  to decide it, write: a term of type `take n xs ++ drop n xs \u2261 xs` in place of `_`',
      'native.List.take-append-drop',
    ],
    [
      'src/Lib.antt:8:11: goal ? in `again`\n    x : \u2115\n' +
        '  \u22a2 ?0 x + 0 \u2261 x  (normal form not shown: the type mentions another hole)\n' +
        '  here ?0 is the hole at src/Lib.antt:7:19',
      'native.Nat.add-zero',
    ],
  ];
  for (const hole of ['_', '?', '?0']) cases.push([`${hole} + 0 = ${hole}`, 'native.Nat.add-zero']);
  for (const [text, expected] of cases) {
    assert.ok(
      search(plan(text)).results.some((hit) => hit.id === expected),
      text,
    );
  }
  record('diagnostics', { total: cases.length, passed: cases.length });
});
