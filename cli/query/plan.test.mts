import assert from 'node:assert/strict';
import test from 'node:test';
import { Check, record } from '../../scripts/shared/results.mts';
import { Kind } from '../catalog/card.mts';
import { readIndex } from '../catalog/read-index.mts';
import { createSearch, installedPlanner } from '../search/search.mts';
import { searchError } from './plan.mts';
import { QueryMode } from './query.mts';

const cards = readIndex();
const plan = installedPlanner(cards);
const search = createSearch(cards);

test('every visible id and lemma name is a first result', () => {
  for (const { id, name } of cards) {
    assert.equal(searchError(id), undefined, id);
    assert.equal(searchError(name), undefined, name);

    const [byId] = search(plan(id)).results;
    const [byName] = name === id ? [byId] : search(plan(name)).results;
    assert.equal(byId?.evidence?.id ?? byId?.id, id, id);
    assert.equal(byName?.evidence?.id ?? byName?.name, name, name);
  }
  record(Check.PLANNER, { total: cards.length, passed: cards.length });
});

test('a query with an operator is read as a goal', () => {
  for (const statement of [
    'a = b',
    'a <= b',
    'x && y',
    'a + b',
    'x -> y',
    'a+b=b+a',
    '(xs : List A) -> length (reverse xs) = length xs',
  ]) {
    assert.deepEqual(plan(statement), { mode: QueryMode.GOAL, statement });
  }
});

test('other words are definitions, or a name when they are written like one', () => {
  assert.deepEqual(plan('length'), { mode: QueryMode.USES, names: ['length'] });
  assert.deepEqual(plan('length take'), { mode: QueryMode.USES, names: ['length', 'take'] });
  assert.deepEqual(plan('std.List.append_assoc'), {
    mode: QueryMode.NAME,
    name: 'std.List.append_assoc',
  });
  assert.deepEqual(plan('replicate_next'), { mode: QueryMode.NAME, name: 'replicate_next' });
});

test('an explicit mode overrides the guess', () => {
  const goal = 'Sublist l (insert dec a l)';

  assert.deepEqual(plan('reverse', QueryMode.USES), { mode: QueryMode.USES, names: ['reverse'] });
  assert.deepEqual(plan('reverse', QueryMode.NAME), { mode: QueryMode.NAME, name: 'reverse' });
  assert.deepEqual(plan(goal, QueryMode.GOAL), { mode: QueryMode.GOAL, statement: goal });
});

test('a query without results gets advice that fits it', () => {
  const renamed = cards.map((card) =>
    card.kind === Kind.RATTLE_LEMMAS && card.family === 'family.51'
      ? { ...card, name: 'drop_take_swap' }
      : card,
  );
  const searchRenamed = createSearch(renamed);

  for (const [text, advice] of [
    ['drop-take-swap', /drop_take_swap/],
    ['lenght-reverse', /length-reverse/],
    ['drop_take_swp', /drop_take_swap/],
    ['+', /operator/i],
    ['frobnicate x = quux', /definition/i],
    ['does frobnicate commute with shuffle', /AnTT/],
  ] as const) {
    const { results, message } = searchRenamed(plan(text));

    assert.deepEqual(results, []);
    assert.match(message!, advice);
  }
});

test('evidence and private originals lead to the lemma of this library', () => {
  for (const card of cards) {
    if (card.kind !== Kind.RATTLE_LEMMAS) continue;
    const { id, imports, family, copiedFrom } = card;

    const [hit] = search({ mode: QueryMode.NAME, name: family }).results;
    assert.equal(hit.id, id);
    assert.deepEqual(hit.imports, imports);

    if (copiedFrom) {
      const [original] = search({ mode: QueryMode.NAME, name: copiedFrom }).results;
      assert.deepEqual(original.instead, { id, imports });
    }
  }
});

test('a copy that is unchecked or differs does not replace the original', () => {
  const copy = cards.find((card) => card.kind === Kind.RATTLE_LEMMAS && card.copiedFrom)!;
  assert.ok(copy.kind === Kind.RATTLE_LEMMAS);
  const original = cards.find(({ id }) => id === copy.copiedFrom)!;

  for (const unusable of [
    { ...copy, checked: false },
    { ...copy, fingerprint: 'different' },
  ]) {
    const [hit] = createSearch([unusable, original])({
      mode: QueryMode.NAME,
      name: original.id,
    }).results;
    assert.equal(hit.id, original.id);
    assert.equal(hit.instead, undefined);
  }
});

test('a goal is found with its hypotheses, its declaration or comments around it', () => {
  for (const [pasted, id] of [
    ['xs ++ [] == xs', 'std.List.Basic.append-nil'],
    ['x + 0 = x', 'native.Nat.add-zero'],
    ['0 + n ≡ n', 'native.Nat.zero-add'],
    ['probe : (x : Nat) -> x + 0 = x\nprobe x = ?', 'native.Nat.add-zero'],
    ['(x : Nat) -> x + 0 = x\nprobe = ?', 'native.Nat.add-zero'],
    ['x + {- note {- nested -} -} 0 = x -- stuck', 'native.Nat.add-zero'],
    ['drop a (take (a + b) xs) = take b (drop a xs)', 'rattle_lemmas.Slice.drop_take_swap'],
    ['a b : Bool\nhb : b = true\nha : a = true\n--------\na && b = true', 'tactic.and-both'],
  ]) {
    assertFinds(pasted, id);
  }
});

test('a term finds the lemma that rewrites it before the lemmas that contain it', () => {
  const [hit] = search(plan('length (reverse xs)')).results;
  assert.equal(hit.id, 'native.List.length-reverse');
});

test('a public name without a lemma is said to be exported, not missing', () => {
  const { message } = search(plan('std.List.attach_with'));
  assert.match(
    message!,
    /^Rattle exports "attach_with" from std\.List, but the index has no lemma/,
  );

  const operator = search(plan('std.List.◌++◌'));
  assert.match(operator.message!, /from std\.List, but the index has no lemma/);
});

test('the name under which another module exports a lemma leads to it', () => {
  const [hit] = search(plan('solver.FieldLaws.div-one')).results;
  assert.equal(hit.id, 'solver.SemifieldLaws.div-one');
});

test('a name with the underscores of another prover leads to the hyphens of this one', () => {
  const { message } = search(plan('List.length_reverse'));
  assert.match(message!, /Closest names: .*length-reverse/);
});

test('prose gets the advice to paste only the goal', () => {
  for (const text of [
    'This is not a goal',
    'src/Lib.antt:4:11: `_` was not determined',
    'I cannot prove this',
  ]) {
    const { results, message } = search(plan(text));

    assert.deepEqual(results, []);
    assert.equal(message, 'Paste only the AnTT goal.');
  }
});

// Excerpts from antt check --goals on unsolved and ill-typed proofs.
test('a message of the checker finds the lemma for the goal that it quotes', () => {
  const messages = [
    [
      'src/Lib.antt:6:11: TypeMismatch: expected type `x + 0 ≡ x`, but this has type `x + 0 ≡ x + 0`',
      'native.Nat.add-zero',
    ],
    [
      'src/Lib.antt:8:12: unsolved ?0 in `empty`: `_` was not determined\n' +
        '  to decide it, write: a term of type `xs ++ [] ≡ xs` in place of `_`',
      'std.List.Basic.append-nil',
    ],
    [
      'src/Lib.antt:10:14: unsolved ?0 in `split`: `_` was not determined\n' +
        '  to decide it, write: a term of type `take n xs ++ drop n xs ≡ xs` in place of `_`',
      'native.List.take-append-drop',
    ],
    [
      'src/Lib.antt:8:11: goal ? in `again`\n    x : ℕ\n' +
        '  ⊢ ?0 x + 0 ≡ x  (normal form not shown: the type mentions another hole)\n' +
        '  here ?0 is the hole at src/Lib.antt:7:19',
      'native.Nat.add-zero',
    ],
    ['_ + 0 = _', 'native.Nat.add-zero'],
    ['? + 0 = ?', 'native.Nat.add-zero'],
    ['?0 + 0 = ?0', 'native.Nat.add-zero'],
  ];

  for (const [message, id] of messages) {
    assertFinds(message, id);
  }
  record(Check.DIAGNOSTICS, { total: messages.length, passed: messages.length });
});

function assertFinds(text: string, id: string) {
  const { results } = search(plan(text));
  assert.ok(
    results.some((hit) => hit.id === id),
    text,
  );
}

test('AnTT computation notes are separate from hypotheses and goals', () => {
  const display = 'xs : List ℕ\nh : length xs < 2 ^ 8\n⊢ length (take 1 xs) ≤ 1';
  const expected = plan(display);
  const context = display.replace('2 ^ 8', '2 ^ 8  (computed: 256)');
  assert.deepEqual(plan(`${context}  (\`take 1 xs\` is stuck on \`xs\`)`), expected);
  assert.deepEqual(plan(`${context}  (unfolded: other term)`), expected);
  const computed = context.replace('⊢ ', '⊢ expanded goal\n  (computed from: ');
  assert.deepEqual(plan(`${computed})  (\`xs\` computes no further: variable)`), expected);
});

test('a function hypothesis stays a single premise in a pasted goal', () => {
  const goal = [
    'A : Type 0',
    'B : Type 0',
    'p : A → B',
    'q : A → B',
    'every : (x : A) → p x ≡ q x',
    '⊢ p ≡ q',
  ].join('\n');
  for (const input of [goal, goal.replaceAll('→', '->')]) {
    const query = plan(input);
    assert.equal(query.mode, QueryMode.GOAL);
    assert.match(
      query.statement?.replaceAll('->', '→') ?? '',
      /\(\(x : A\) → p x ≡ q x\) → p ≡ q$/,
    );
    assert.equal(search(query).results[0]?.id, 'std.Path.fun_ext');
  }
});

test('a function parameter before another variable can keep its name', () => {
  const goal = [
    'l : Level',
    'R : Type l',
    'D : Semifield R',
    'char_zero : (n : ℕ) → nat (suc n) ≢ 𝟘',
    'c : F',
    'hyp : ¬ Holds (is_zero c)',
    '⊢ cast D c ≢ 𝟘',
  ].join('\n');
  assert.equal(search(plan(goal)).results[0]?.id, 'solver.Numbers.F.cast-ne-zero');
});
