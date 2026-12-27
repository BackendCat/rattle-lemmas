import assert from 'node:assert/strict';
import test from 'node:test';
import { isUpstream } from '../../cli/catalog/card.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { createResolver, type Resolution } from '../../cli/show/resolve.mts';
import { createShow, type Guide } from '../../cli/show/show.mts';
import { checkDeclaration, checkShown, SnippetKind, snippets } from './installed.mts';

const cards = readIndex();
const resolve = createResolver(cards);
const show = createShow(cards);

test('a printed type must preserve universe polymorphism and conclusion', () => {
  const { card, guide } = lemma('std.List.reverse-reverse');
  assert.ok(isUpstream(card));
  checkShown(card, guide);

  const narrow = guide.statement!.replace(/^\{ℓ\} /, '').replace('Type ℓ', 'Type 0');
  for (const statement of [narrow, 'False']) {
    assert.throws(() => checkShown(card, { ...guide, statement }), /reverse-reverse/);
  }
});

test('a comment cannot supply an import', () => {
  const { guide, resolution } = lemma('std.List.reverse-reverse');
  const comment = `-- ${guide.imports[0]}`;
  const importFile = `{- outer {- inner -}\n${guide.imports[0]}\n-}`;
  assert.throws(() => snippets(resolution, { ...guide, importFile }), /reverse-reverse/);

  for (const change of [{ imports: [comment] }, { importFile: comment }]) {
    assert.throws(() => snippets(resolution, { ...guide, ...change }), /reverse-reverse/);
  }
});

test('a comment cannot supply the proof of a tactic example', () => {
  const { guide, resolution } = lemma('tactic.and-both');

  requireDeclaration(resolution, { ...guide, examples: ['-- no proof'] });
  assert.throws(() => snippets(resolution, { ...guide, examples: [] }));
});

test('a comment cannot supply the proof of a family application', () => {
  const { guide, resolution } = lemma('family.167');
  const { application, ...evidence } = guide.evidence!;
  assert.ok(application);

  requireDeclaration(resolution, {
    ...guide,
    evidence: { ...evidence, application: '-- no proof' },
  });
  assert.throws(() => snippets(resolution, { ...guide, evidence }));
});

function lemma(id: string) {
  const card = cards.find((candidate) => candidate.id === id)!;
  return { card, guide: show(id)!, resolution: resolve(card) };
}

/** The text is accepted only together with the declaration that AnTT found in it. */
function requireDeclaration(resolution: Resolution, guide: Guide) {
  const proof = snippets(resolution, guide).find(({ kind }) => kind !== SnippetKind.IMPORTS)!;
  for (const declared of [[], ['unrelated']]) {
    assert.throws(() => checkDeclaration(proof, declared), /missing declaration/);
  }
}
