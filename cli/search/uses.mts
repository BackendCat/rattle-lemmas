/**
 * Search by definitions: which statements use the words of the query, and which words none
 * of the shown results uses.
 * @module
 */

import { Closeness } from './closeness.mts';
import type { Comparison } from './criteria.mts';
import { type Entry, isDefinitionName, isSuffixedOperator } from './entries.mts';
import type { DefinitionLookup } from './lookups.mts';
import { Match } from './match.mts';

export function compareUses(words: readonly string[], usersOf: DefinitionLookup): Comparison[] {
  // Numbers and operators cannot select an entry, so they do not count against one either.
  const usersByWord = words
    .filter((word) => isDefinition(word, usersOf))
    .map((word) => usersOf(word) ?? new Set<Entry>());
  const users = new Set(usersByWord.flatMap((entries) => [...entries]));

  return [...users].map((entry) => {
    const usedWords = usersByWord.filter((entries) => entries.has(entry)).length;
    const otherNames = Math.max(0, entry.names.size - usedWords);
    return {
      entry,
      match: Match.NAMES,
      closeness: Closeness.NONE,
      similarity: usedWords / (usersByWord.length + otherNames),
      usesAll: usedWords === usersByWord.length,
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
  return isDefinitionName(word) && (!isSuffixedOperator(word) || usersOf(word) !== undefined);
}
