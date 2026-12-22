import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { Kind } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { readJson, root } from '../../cli/paths.mts';
import { createQuery, createSearch } from '../../cli/search/search.mts';
import { FamilyStatus } from '../harvest/candidates.mts';
import { reviewedAnswers } from '../harvest/review.mts';
import { answerCard, assignTacticIds, reviewedId, scratchModule } from './answers.mts';

const queue = reviewedAnswers();
const index = readAllCards();
const targets = new Map(index.filter((c) => 'path' in c || 'family' in c).map((c) => [c.id, c]));

test('a tactic replays the goal with the recorded definitions and no library imports', () => {
  const row = queue.find((r) => r.status === FamilyStatus.TACTIC)!;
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
  for (const row of queue.filter((r) => r.answer?.target)) {
    const card = answerCard(row, targets);
    assert.ok(card.target);
    const declaration = targets.get(card.target);
    assert.ok(declaration?.imports);
    const saved = declaration.applications?.find((c) => c.fingerprint === row.fingerprint);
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
  const markdown = readFileSync(join(root, 'data/index/LEMMAS.md'), 'utf8');
  const rows = markdown.split('\n').filter((line) => line.startsWith('| ['));
  const goals = index.flatMap((c) => ('applications' in c ? (c.applications ?? []) : []));
  assert.equal(rows.length, index.length + goals.length);
  assert.ok(rows.some((line) => line.includes('| tactic |') && line.includes('`grind`')));
});

test('lookup by statement and definitions returns one hit per declaration and the right application', () => {
  const query = createQuery(index);
  for (const c of index) {
    if (!('applications' in c)) continue;
    for (const goal of c.applications ?? []) {
      const hits = query({ statement: goal.statement, names: goal.names });
      assert.equal(new Set(hits.map((h) => h.id)).size, hits.length);
      assert.equal(hits[0].id, c.id);
      assert.equal(hits[0].application?.fingerprint, goal.fingerprint);
    }
  }
});

test('each replaced private statement finds its checked proof and names its substitute', () => {
  const search = createSearch(index);
  for (const id of Object.keys(readJson<object>(join(root, 'data/replacements.json')))) {
    const original = index.find((c) => c.id === id)!;
    const target = search({ name: id }).results[0].instead;
    assert.ok(target, id);
    const results = search({ statement: original.statement! }).results;
    const replacement = results.find((r) => r.id === target.id);
    assert.ok(replacement?.checked && replacement.examples.length > 0, id);
    assert.ok(
      results[0].id === target.id ||
        (results[0].kind === Kind.TACTIC &&
          results[0].statement === original.statement &&
          results[0].examples[0].endsWith(' = grind')),
      id,
    );
  }
});

test('new review targets use the qualified id while historical rows keep their original spelling', () => {
  const row = queue.find((r) => r.answer?.target === 'powers.pow256')!;
  const id = index.find((c) => c.kind === Kind.RATTLE_LEMMAS && c.family === 'family.149')!.id;
  assert.equal(reviewedId('powers.pow256'), id);
  assert.equal(reviewedId(id), id);
  const { imports, proof } = answerCard(row, targets);
  assert.equal(
    answerCard({ ...row, answer: { ...row.answer!, target: id, imports, proof } }, targets).target,
    id,
  );
});

test('a new tactic cannot take an issued name, even earlier in review order', () => {
  const issued = readJson<Parameters<typeof assignTacticIds>[1]>(join(root, 'public.json'));
  const tactics = index.filter((c) => c.kind === Kind.TACTIC);
  const original = tactics.find((c) => c.id === 'tactic.counted')!;
  const newcomer = { ...tactics.find((c) => c.id === 'tactic.is_same')!, name: original.name };
  const side = tactics.filter((c) => c.id.startsWith('tactic.side~'));
  assert.equal(side.length, 2);
  for (const order of [
    [newcomer, original],
    [original, newcomer],
  ]) {
    const pair = [...order, ...side].map((c) => ({ ...c, id: `tactic.${c.name}` }));
    assignTacticIds(pair, issued);
    assert.equal(pair[order.indexOf(original)].id, original.id);
    assert.equal(
      pair[order.indexOf(newcomer)].id,
      `${original.id}~${newcomer.fingerprint.slice(0, 10)}`,
    );
    assert.deepEqual(pair.slice(2), side);
  }
});
