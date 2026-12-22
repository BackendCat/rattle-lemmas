/**
 * The order of search results. Each criterion only decides between entries that all earlier
 * ones consider equal.
 * @module
 */

import type { Closeness } from './closeness.mts';
import type { Entry } from './entries.mts';
import type { Match } from './match.mts';
import type { SearchTarget } from './target.mts';

/** What an entry has in common with the query. */
export interface Comparison {
  readonly entry: Entry;
  readonly match: Match;

  readonly closeness: Closeness;

  /** The share of common vocabulary, from 0 to 1. */
  readonly similarity: number;

  /** The entry uses every definition that the query lists. */
  readonly usesAll: boolean;
}

/** One number per criterion, most important first. */
export function scoresOf(comparison: Comparison, target: SearchTarget): number[] {
  const { entry, closeness, similarity, usesAll } = comparison;
  const { name, shape } = target;
  const hasSameStatement = target.fingerprint === entry.card.fingerprint;
  const hasSameConclusion =
    shape !== undefined && shape.conclusionPattern === entry.shape?.conclusionPattern;

  return [
    hasSameStatement ? 1 : 0,
    // An example or a re-export can answer to the same name.
    entry.declaration.name === name ? 1 : 0,
    closeness,
    usesAll ? 1 : 0,
    // Explicit modules tell apart definitions with the same short name.
    target.hasNames ? overlap(target.definitions, entry.definitions) : 0,
    similarity,
    // The requested fact can also occur as a mere premise of another lemma.
    hasSameConclusion ? 1 : 0,
    // Several proofs can state one fact, and only some of them can be imported.
    entry.card.imports ? 1 : 0,
    overlap(shape?.allNames, entry.shape?.allNames),
    namespaceRank(entry.qualifiedName),
    // The shorter name is the closer completion of a partial one.
    name ? -entry.qualifiedName.length : 0,
  ];
}

/** Sorts higher scores first. */
export function compareScores(left: readonly number[], right: readonly number[]): number {
  const decisive = left.findIndex((score, i) => score !== right[i]);
  return decisive < 0 ? 0 : right[decisive] - left[decisive];
}

/** Common dependencies of Rattle projects go first. */
function namespaceRank(name: string): number {
  const namespaces = ['Rattle.core.', 'std.', 'native.'];
  return namespaces.findIndex((namespace) => name.startsWith(namespace));
}

/** The common part of two vocabularies, from 0 to 1. */
export function overlap(
  left: ReadonlySet<string> = new Set(),
  right: ReadonlySet<string> = new Set(),
): number {
  const common = [...left].filter((name) => right.has(name)).length;
  return common > 0 ? common / (left.size + right.size - common) : 0;
}
