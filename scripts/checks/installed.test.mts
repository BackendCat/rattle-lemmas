import assert from 'node:assert/strict';
import test from 'node:test';
import { isUpstream } from '../../cli/catalog/card.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { createResolver } from '../../cli/search/resolve.mts';
import { createShow, type Guide } from '../../cli/show/show.mts';
import { checkDeclaration, SnippetKind, snippets, statementProbe } from './installed.mts';

const cards = readIndex();
const resolve = createResolver(cards);
const show = createShow(cards);
const reverse = cards.find((c) => c.id === 'std.List.reverse-reverse')!;

test('a printed type must preserve universe polymorphism and conclusion', () => {
  assert.ok(isUpstream(reverse));
  const item = show(reverse.id)!;
  statementProbe(reverse, item);
  const narrow = item.statement!.replace(/^\{\u2113\} /, '').replace('Type \u2113', 'Type 0');
  for (const statement of [narrow, 'False']) {
    assert.throws(() => statementProbe(reverse, { ...item, statement }), /reverse-reverse/);
  }
});

test('a comment cannot supply an import or a proof', () => {
  const item = show(reverse.id)!;
  const comment = `-- ${item.imports[0]}`;
  assert.throws(
    () => snippets(resolve(reverse), { ...item, imports: [comment] }),
    /reverse-reverse/,
  );
  assert.throws(
    () => snippets(resolve(reverse), { ...item, importFile: comment }),
    /reverse-reverse/,
  );

  for (const id of ['tactic.and-both', 'family.167']) {
    const target = resolve(cards.find((c) => c.id === id)!);
    const guide = show(id)!;
    const withProof = (proof?: string): Guide =>
      guide.evidence
        ? { ...guide, evidence: { ...guide.evidence, application: proof } }
        : { ...guide, examples: proof ? [proof] : [] };

    const row = snippets(target, withProof('-- no proof')).find(
      ({ kind }) => kind !== SnippetKind.IMPORTS,
    )!;
    assert.throws(() => checkDeclaration(row, []), /missing declaration/);
    assert.throws(() => checkDeclaration(row, ['unrelated']), /missing declaration/);
    assert.throws(() => snippets(target, withProof()));
  }
});
