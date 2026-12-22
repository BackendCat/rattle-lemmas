import type { Entry } from './entries.mts';
import { matcher } from './match.mts';
import type { Shape } from './shape.mts';

// What an entry has in common with the query.
export interface Comparison {
  entry: Entry;
  shape: Shape | undefined;
  qualifiedNames: Set<string>;
  name: string | undefined;
  // The fingerprints agree, so statement and definitions are the same.
  exact: boolean;
  // The entry was found under this very name.
  byName: boolean;
  closeness: number;
  // The entry uses every requested definition.
  complete: boolean;
  similarity: number;
}

// Compares two results criterion by criterion, in the order listed below.
export function compareScores(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return b[i] - a[i];
  }
  return 0;
}

export function scores(comparison: Comparison): number[] {
  return criteria.map(({ score }) => score(comparison));
}

interface Criterion {
  name: string;
  why: string;
  score: (comparison: Comparison) => number;
}

const criteria: Criterion[] = [
  {
    name: 'fingerprint',
    why: 'The same normalized statement over the same definitions is the strongest evidence.',
    score: (c) => Number(c.exact),
  },
  {
    name: 'exact name',
    why: 'An explicit name, alias or id should beat a substring.',
    score: (c) => (c.name && c.entry.declaration.name === c.name ? 2 : Number(c.byName)),
  },
  {
    name: 'statement shape',
    why: 'Similar conclusions and premises say more than shared vocabulary.',
    score: (c) => c.closeness,
  },
  {
    name: 'all definitions',
    why: 'A complete match takes priority over the size of the statement vocabulary.',
    score: (c) => Number(c.complete),
  },
  {
    name: 'qualified names',
    why: 'Explicit modules distinguish definitions with the same short name.',
    score: ({ qualifiedNames, entry }) =>
      qualifiedNames.size > 0 ? overlap(qualifiedNames, entry.definitions) : 0,
  },
  {
    name: 'short names',
    why: 'Shared names matter even when the caller omits module paths.',
    score: (c) => c.similarity,
  },
  {
    name: 'conclusion',
    why: 'The requested fact may occur only as a premise in another lemma.',
    score: ({ shape, entry }) => (shape && shape.conclusion === entry.shape?.conclusion ? 1 : 0),
  },
  {
    name: 'usable proof',
    why: 'Prefer a usable route when different proofs state the same fact.',
    score: (c) => (c.entry.card.imports ? 1 : 0),
  },
  {
    name: 'binder types',
    why: 'Matching parameter types make an otherwise similar lemma easier to apply.',
    score: ({ shape, entry }) =>
      shape && entry.shape ? overlap(shape.types, entry.shape.types) : 0,
  },
  {
    name: 'namespace',
    why: 'Break ties in favor of common Rattle dependencies, starting with native.',
    score: (c) => namespaceRank(c.entry.qualified),
  },
  {
    name: 'name length',
    why: 'A shorter qualified name is a closer completion of a partial name.',
    score: ({ name, entry }) => (name ? -entry.qualified.length : 0),
  },
];

function namespaceRank(name: string): number {
  if (name.startsWith('native.')) return 3;
  if (name.startsWith('std.')) return 2;
  return name.startsWith('Rattle.core.') ? 1 : 0;
}

// The shared part of two vocabularies, from 0 to 1.
export function overlap(wanted: Set<string>, found: Set<string>): number {
  let common = 0;
  for (const name of wanted) {
    if (found.has(name)) common++;
  }
  return common > 0 ? common / (wanted.size + found.size - common) : 0;
}

// How close two statements are, from the same text down to a looser reading.
const Closeness = {
  SAME_TEXT: 6,
  SAME_PATTERN: 5,
  SAME_PATTERN_IN_EXAMPLE: 4.5,
  MIRRORED_EQUATIONS: 4,
  REORDERED_PREMISES: 3,
  ONE_DIRECTION: 2,
  REGROUPED: 1,
  CONCLUSION_ONLY: 0.5,
  NONE: 0,
} as const;

export function createClosenessTo(wanted: Shape) {
  const matches = matcher(wanted.body);
  return ({ shape, application }: Entry): number => {
    if (!shape) return Closeness.NONE;
    const closeness = compareShapes(wanted, shape);
    if (closeness !== Closeness.NONE) return closeness;

    // A bare goal can match the conclusion of a lemma that has premises.
    const conclusionOnly = !wanted.premises && shape.premises;
    if (!matches(conclusionOnly ? shape.terms : shape.body, conclusionOnly)) return Closeness.NONE;
    if (conclusionOnly) return Closeness.CONCLUSION_ONLY;
    return application ? Closeness.SAME_PATTERN_IN_EXAMPLE : Closeness.SAME_PATTERN;
  };
}

function compareShapes(wanted: Shape, candidate: Shape): number {
  if (wanted.exact === candidate.exact) return Closeness.SAME_TEXT;
  if (wanted.pattern === candidate.pattern) return Closeness.SAME_PATTERN;
  if (wanted.symmetric === candidate.symmetric) return Closeness.MIRRORED_EQUATIONS;
  if (wanted.reordered === candidate.reordered) return Closeness.REORDERED_PREMISES;
  if (candidate.equivalent.includes(wanted.symmetric)) return Closeness.ONE_DIRECTION;
  if (wanted.flat === candidate.flat) return Closeness.REGROUPED;
  return Closeness.NONE;
}
