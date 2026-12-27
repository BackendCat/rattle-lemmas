import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { type Answer, applicationsOf, isUpstream, Kind } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { ROOT, readJson } from '../../cli/paths.mts';
import { QueryMode } from '../../cli/query/query.mts';
import { createQuery, createSearch } from '../../cli/search/search.mts';
import { FamilyStatus } from '../harvest/candidates.mts';
import { reviewedAnswers } from '../harvest/review.mts';
import { reviewedId } from '../harvest/reviewed-families.mts';
import { answerCard, assignTacticIds, type IssuedTactics, scratchModule } from './answers.mts';

const answers = reviewedAnswers();
const cards = readAllCards();
const targets = new Map(
  cards.filter((card) => isUpstream(card) || 'family' in card).map((card) => [card.id, card]),
);

test('a tactic replays the goal with the recorded definitions and no library imports', () => {
  const row = answers.find((answer) => answer.status === FamilyStatus.TACTIC)!;
  const card = answerCard(row, targets);
  const text = scratchModule(card);
  assert.ok(text.endsWith(` = ${card.proof}\n`));
  assert.equal(card.target, undefined);

  const recipe = row.answer!;
  for (const change of [
    { imports: ['from rattle_lemmas.List use take_add', ...recipe.imports] },
    { proof: 'grind\nprobe = sorry' },
    { proof: 'grind (foo)' },
    { unfold: 'replicate' },
    { imports: [] },
    { parameters: ['(suc n)'] },
  ]) {
    assert.throws(() => answerCard({ ...row, answer: { ...recipe, ...change } }, targets));
  }
  assert.throws(() => answerCard({ ...row, statement: `${row.statement} x` }, targets));
});

test('one-step applications require the exact public target, import and proof', () => {
  for (const row of answers.filter((answer) => answer.answer?.target)) {
    const card = answerCard(row, targets);
    assert.ok(card.target);
    assert.throws(() => answerCard({ ...row, status: FamilyStatus.TACTIC }, targets));
    assert.throws(() => answerCard({ ...row, status: FamilyStatus.NEW }, targets));
    const declaration = targets.get(card.target);
    assert.ok(declaration?.imports);
    const saved = applicationsOf(declaration).find((goal) => goal.fingerprint === row.fingerprint);
    assert.deepEqual(card, saved);

    const recipe = row.answer!;
    for (const change of [
      { target: 'missing' },
      { proof: 'grind (unknown)' },
      { imports: recipe.imports.slice(0, -1) },
    ]) {
      assert.throws(() => answerCard({ ...row, answer: { ...recipe, ...change } }, targets));
    }
  }
});

test('Markdown lists declarations and every checked statement', () => {
  const markdown = readFileSync(join(ROOT, 'data/index/LEMMAS.md'), 'utf8');
  const rows = markdown
    .split('\n')
    .filter((line) => line.startsWith('| [') || line.startsWith('| `'));
  const goals = cards.flatMap(applicationsOf);
  assert.equal(rows.length, cards.length + goals.length);
  assert.doesNotMatch(markdown, /github\.com\/liubf21\/rattle-(lz4|bpe)\//);
  for (const row of rows.filter((line) => line.startsWith('| `'))) {
    assert.match(row, /no longer public\) \|/);
  }
  assert.ok(rows.some((line) => line.includes('| tactic |') && line.includes('`grind`')));
});

test('lookup by statement and definitions returns one hit per declaration and the right application', () => {
  const query = createQuery(cards);
  for (const card of cards) {
    for (const goal of applicationsOf(card)) {
      const hits = query({ mode: QueryMode.GOAL, statement: goal.statement, names: goal.names });
      assert.equal(new Set(hits.map((hit) => hit.id)).size, hits.length);
      assert.equal(hits[0].id, card.id);
      assert.equal(hits[0].application?.fingerprint, goal.fingerprint);
    }
  }
});

test('each replaced private statement finds its checked proof and names its substitute', () => {
  const search = createSearch(cards);
  for (const id of Object.keys(readJson<object>(join(ROOT, 'data/review/replacements.json')))) {
    const original = cards.find((card) => card.id === id)!;
    const target = search({ mode: QueryMode.NAME, name: id }).results[0].instead;
    assert.ok(target, id);
    const results = search({ mode: QueryMode.GOAL, statement: original.statement! }).results;
    const replacement = results.find((result) => result.id === target.id);
    assert.ok(replacement?.checked && replacement.examples.length > 0, id);

    const [first] = results;
    const isProvedByGrind =
      first.kind === Kind.TACTIC &&
      first.statement === original.statement &&
      first.examples[0].endsWith(' = grind');
    assert.ok(first.id === target.id || isProvedByGrind, id);
  }
});

test('new review targets use the qualified id while historical rows keep their original spelling', () => {
  const row = answers.find((answer) => answer.answer?.target === 'powers.pow256')!;
  const { id } = cards.find(
    (card) => card.kind === Kind.RATTLE_LEMMAS && card.family === 'family.149',
  )!;
  assert.equal(reviewedId('powers.pow256'), id);
  assert.equal(reviewedId(id), id);

  const { imports, proof } = answerCard(row, targets);
  const answer = { ...row.answer!, target: id, imports, proof };
  assert.equal(answerCard({ ...row, answer }, targets).target, id);
});

test('a new tactic cannot take an issued name, even earlier in review order', () => {
  const issued = readJson<IssuedTactics>(join(ROOT, 'public.json'));
  const tactics = cards.filter((card) => card.kind === Kind.TACTIC);
  const original = tactics.find((card) => card.id === 'tactic.counted')!;
  const isSame = tactics.find((card) => card.id === 'tactic.is_same')!;
  const newcomer = { ...isSame, name: original.name };
  const side = tactics.filter((card) => card.id.startsWith('tactic.side~'));
  assert.equal(side.length, 2);

  for (const order of [
    [newcomer, original],
    [original, newcomer],
  ]) {
    const renumbered = [...order, ...side].map((card) => ({ ...card, id: `tactic.${card.name}` }));
    assignTacticIds(renumbered, issued);

    const idOf = ({ fingerprint }: Answer) =>
      renumbered.find((card) => card.fingerprint === fingerprint)!.id;
    assert.equal(idOf(original), original.id);
    assert.equal(idOf(newcomer), `${original.id}~${newcomer.fingerprint.slice(0, 10)}`);
    assert.deepEqual(renumbered.slice(2), side);
  }
});

test('the table keeps import restrictions and the order of example arguments', () => {
  const markdown = readFileSync(join(ROOT, 'data/index/LEMMAS.md'), 'utf8');
  const rows = markdown.split('\n');
  const items = cards.flatMap((card) => [card, ...applicationsOf(card)]);
  const warnings = items.flatMap((item) => (item.notice ? [item.notice] : []));
  assert.ok(warnings.length > 0);
  for (const warning of warnings) {
    assert.ok(markdown.includes(warning), warning);
  }
  const proof = rows.find((row) => row.includes('append_inj hyp5'))!;
  assert.match(proof, /Parameters: .*hyp4 hyp5/);
});
