/**
 * Compares a printed guide with its card and lists the texts in it that AnTT has to accept.
 * @module
 */

import assert from 'node:assert/strict';
import { join } from 'node:path';
import {
  type Application,
  applicationsOf,
  type Family,
  Kind,
  type Recipe,
  type Upstream,
} from '../../cli/catalog/card.mts';
import { ROOT, readJson } from '../../cli/paths.mts';
import type { Resolution } from '../../cli/show/resolve.mts';
import type { Guide } from '../../cli/show/show.mts';
import { stripComments } from '../shared/declarations.mts';
import { Check } from '../shared/results.mts';

export const SnippetKind = {
  IMPORTS: Check.IMPORTS,
  EXAMPLES: Check.EXAMPLES,
  FAMILY_APPLICATIONS: Check.FAMILY_APPLICATIONS,
} as const;
export type SnippetKind = (typeof SnippetKind)[keyof typeof SnippetKind];

export interface Snippet {
  id: string;
  text: string;
  kind: SnippetKind;
  declaration?: string;
}

const RECIPES = readJson<Record<string, Recipe>>(
  join(ROOT, 'data/review/family-applications.json'),
);

export function checkShown(card: Upstream, shown: Guide) {
  // A proof at any universe level also works at level zero. Require the
  // whole source signature before checking the printed type in AnTT.
  assert.equal(shown.statement, card.statement, card.id);
  assert.deepEqual(shown.imports, card.imports, card.id);
}

export function snippets({ card, evidence, copy }: Resolution, shown: Guide): Snippet[] {
  const id = evidence?.id ?? card.id;
  const applications = applicationsOf(card);
  const ownExamples = card.kind === Kind.TACTIC ? [card] : applications;
  const examples = evidence ? [] : ownExamples;
  assert.equal(shown.examples.length, examples.length, id);

  return [
    ...importSnippet(id, card.imports ?? [], shown.imports, shown.importFile),
    ...importSnippet(id, copy?.imports ?? [], shown.instead?.imports ?? []),
    ...examples.map((recipe, index) => ({
      id,
      text: shown.examples[index],
      kind: SnippetKind.EXAMPLES,
      declaration: exampleName(recipe),
    })),
    ...(evidence ? applicationSnippet(evidence, applications, shown) : []),
  ];
}

function importSnippet(id: string, expected: string[], shown: string[], file?: string): Snippet[] {
  assert.deepEqual(shown, expected, id);
  if (expected.length === 0) return [];

  const text = file ?? shown.join('\n');
  const lines = stripComments(text)
    .split('\n')
    .map((line) => line.trim());
  for (const line of expected) {
    assert.ok(/^from .+ use .+/.test(line) && lines.includes(line), `${id} missing ${line}`);
  }

  return [{ id, text, kind: SnippetKind.IMPORTS }];
}

function applicationSnippet(
  { id, statement }: Family,
  applications: Application[],
  shown: Guide,
): Snippet[] {
  const recipe =
    RECIPES[id] ?? applications.find((application) => application.statement === statement);
  const text = shown.evidence?.application;
  assert.equal(Boolean(text), Boolean(recipe), id);
  if (!recipe || !text) return [];

  return [{ id, text, kind: SnippetKind.FAMILY_APPLICATIONS, declaration: exampleName(recipe) }];
}

function exampleName(recipe: Recipe): string {
  const imports = recipe.imports.join(' ').split(/[,\s]+/);
  let name = recipe.name;
  while (imports.includes(name)) {
    name += '-example';
  }
  return name;
}

export function checkDeclaration({ id, declaration }: Snippet, names: string[] = []) {
  if (declaration) {
    assert.ok(names.includes(declaration), `${id} missing declaration ${declaration}`);
  }
}
