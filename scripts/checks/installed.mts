import assert from 'node:assert/strict';
import { join } from 'node:path';
import { Kind, type Recipe, type Upstream } from '../../cli/catalog/card.mts';
import { readJson, root } from '../../cli/paths.mts';
import type { Resolution } from '../../cli/search/rank.mts';
import { stripComments } from '../index/declarations.mts';
import type { Guide } from './parity.mts';

export function statementProbe(card: Upstream, shown: Guide) {
  // A proof at any universe level also works at level zero. Require the
  // whole source signature before checking the printed type in AnTT.
  assert.equal(shown.statement, card.statement, card.id);
  assert.deepEqual(shown.imports, card.imports, card.id);
  return { statement: shown.statement, imports: shown.imports };
}

export const SnippetKind = {
  IMPORTS: 'imports',
  EXAMPLES: 'examples',
  APPLICATIONS: 'applications',
} as const;
export type SnippetKind = (typeof SnippetKind)[keyof typeof SnippetKind];

export interface Snippet {
  id: string;
  text: string;
  kind: SnippetKind;
  declaration?: string;
}

const recipes = readJson<Record<string, Recipe>>(join(root, 'data/family-applications.json'));

function exampleName(recipe: Recipe) {
  const imports = recipe.imports.join(' ').split(/[,\s]+/);
  let name = recipe.name;
  while (imports.includes(name)) name += '-example';
  return name;
}

export function snippets({ card, evidence, copy }: Resolution, shown: Guide) {
  const id = evidence?.id ?? card.id;
  const rows: Snippet[] = [];
  function checkImports(expected: string[], actual: string[], file?: string) {
    assert.deepEqual(actual, expected, id);
    if (expected.length === 0) return;
    const text = file ?? actual.join('\n');
    const lines = stripComments(text)
      .split('\n')
      .map((line) => line.trim());
    for (const line of expected) {
      assert.ok(/^from .+ use .+/.test(line) && lines.includes(line), `${id} missing ${line}`);
    }
    rows.push({ id, text, kind: SnippetKind.IMPORTS });
  }
  checkImports(card.imports ?? [], shown.imports, shown.importFile);
  checkImports(copy?.imports ?? [], shown.instead?.imports ?? []);

  const uses = 'applications' in card ? (card.applications ?? []) : [];
  const examples = evidence ? [] : card.kind === Kind.TACTIC ? [card] : uses;
  assert.equal(shown.examples.length, examples.length, id);
  examples.forEach((recipe, i) => {
    rows.push({
      id,
      text: shown.examples[i],
      kind: SnippetKind.EXAMPLES,
      declaration: exampleName(recipe),
    });
  });
  if (evidence) {
    const recipe = recipes[id] ?? uses.find((a) => a.statement === evidence.statement);
    const text = shown.evidence?.application;
    assert.equal(Boolean(text), Boolean(recipe), id);
    if (recipe && text) {
      rows.push({ id, text, kind: SnippetKind.APPLICATIONS, declaration: exampleName(recipe) });
    }
  }
  return rows;
}

export function checkDeclaration(row: Snippet, names: string[] = []) {
  if (row.declaration) {
    assert.ok(names.includes(row.declaration), `${row.id} missing declaration ${row.declaration}`);
  }
}
