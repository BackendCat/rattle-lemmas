/**
 * Search by definitions: which statements use the words of the query, and which words none
 * of the shown results uses.
 * @module
 */

import { Closeness } from './closeness.mts';
import type { Comparison } from './criteria.mts';
import { type Entry, isDefinitionName, isHexLiteral, isSuffixedOperator } from './entries.mts';
import type { DefinitionLookup } from './lookups.mts';
import { Match } from './match.mts';

/**
 * Numbers and operators do not count, neither for an entry nor against it. Only when no
 * definition is used anywhere can a hexadecimal literal select entries.
 */
export function compareUses(words: readonly string[], usersOf: DefinitionLookup): Comparison[] {
  const definitions = words.filter((word) => isDefinition(word, usersOf));
  const comparisons = compareWords(definitions, usersOf);
  return comparisons.length > 0 ? comparisons : compareWords(words.filter(isHexLiteral), usersOf);
}

function compareWords(words: readonly string[], usersOf: DefinitionLookup): Comparison[] {
  const usersByWord = words.map((word) => usersOf(word) ?? new Set<Entry>());
  const users = new Set(usersByWord.flatMap((entries) => [...entries]));

  return [...users].map((entry) => {
    const usedWords = usersByWord.filter((entries) => entries.has(entry)).length;
    const otherNames = Math.max(0, entry.names.size - usedWords);
    return {
      entry,
      match: Match.NAMES,
      closeness: Closeness.NONE,
      similarity: usedWords / (words.length + otherNames),
      usesAll: usedWords === words.length,
    };
  });
}

export function unusedWords(
  words: readonly string[],
  shown: readonly Entry[],
  usersOf: DefinitionLookup,
): string[] {
  if (words.length < 2) return [];
  return words.filter(
    (word) => isDefinition(word, usersOf) && !shown.some((entry) => usersOf(word)?.has(entry)),
  );
}

/** A few operators, such as `*ℤ`, are definitions of their own that statements use. */
function isDefinition(word: string, usersOf: DefinitionLookup): boolean {
  if (!isDefinitionName(word) || isHexLiteral(word)) return false;
  return !isSuffixedOperator(word) || usersOf(word) !== undefined;
}
