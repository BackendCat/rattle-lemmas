/**
 * What to tell users whose query or id found nothing, or only a part of what they asked for.
 * @module
 */

import { findCard } from '../catalog/renames.mts';
import { lastComponent, tokens } from '../catalog/syntax.mts';
import { searchError } from '../query/plan.mts';
import { QueryMode } from '../query/query.mts';
import { followUp } from '../show/shell.mts';
import { isDefinitionName, isHexLiteral, isSuffixedOperator } from './entries.mts';
import type { SearchIndex } from './rank.mts';
import type { Search } from './reply.mts';
import type { SearchResult } from './result.mts';

const MAX_SUGGESTIONS = 3;

/** Almost any short name is one edit away from another. */
const MIN_SUGGESTION_LENGTH = 4;

const OPERATOR_ADVICE =
  'Include the operands of the operator in a goal or search for a definition.';
export function adviceForGoal(statement = '', spaced?: string): string {
  if (isOnlySigns(statement) || isSuffixedOperator(statement)) {
    return OPERATOR_ADVICE;
  }
  const hint = spaced
    ? `Also tried with spaces: ${spaced}\nTry`
    : 'Put spaces around operators, try';
  return (
    `Nothing in the index matches this goal. ${hint} fewer premises or search by definition. ` +
    'Report a missing lemma: https://github.com/BackendCat/rattle-lemmas/issues/new/choose'
  );
}

export function adviceForName(index: SearchIndex, name: string): string {
  if (isOnlySigns(name)) return OPERATOR_ADVICE;
  return (
    exportNotice(index, name) ?? `No lemma is called "${name}". ${spellingAdvice(index, name)}`
  );
}

export function adviceForUses(index: SearchIndex, names: readonly string[]): string {
  if (names.length !== 1) {
    return 'Try fewer definition names or paste the AnTT goal.';
  }

  const [word] = names;
  if (!isDefinitionName(word) || isHexLiteral(word)) return OPERATOR_ADVICE;

  const notice = exportNotice(index, word);
  if (notice) {
    return notice;
  }
  if (isLemmaName(index, word)) {
    return `No match as a definition. Try ${followUp('find', '--as', QueryMode.NAME, '--', word)}`;
  }
  if (isSuffixedOperator(word)) return OPERATOR_ADVICE;
  return `No statement uses "${word}". ${spellingAdvice(index, word)}`;
}

/** Says which definitions were searched for without their module. */
export function aliasNotice(names: readonly string[]): string {
  const searched = names.map((name) => `"${lastComponent(name)}" in place of "${name}"`);
  return `Searched for ${searched.join(' and ')}, whose module is not in the index.`;
}

function isOnlySigns(text: string): boolean {
  return /^[^\p{L}\p{N}]+$/u.test(text);
}

/** What to say about a public name of Rattle that no lemma of the index has. */
export function exportNotice(index: SearchIndex, name: string): string | undefined {
  const [module, ...others] = index.modulesOf(name);
  if (!module) return undefined;

  const more = others.length > 0 ? ` and ${others.length} more` : '';
  const notice =
    `Rattle exports "${lastComponent(name)}" from ${module}${more}, ` +
    'but the index has no lemma under that name.';
  if (!isDefinitionName(name) || !index.usersOf(name)?.size) return notice;
  return `${notice} Search by definition: ${followUp('find', '--as', QueryMode.USES, '--', name)}`;
}

function isLemmaName({ byName, byId }: SearchIndex, word: string): boolean {
  return byName.has(word) || findCard(byId, word) !== undefined;
}

function spellingAdvice(index: SearchIndex, word: string): string {
  const names = [word, lastComponent(word)]
    .map((spelling) => closestNames(index, spelling))
    .find((closest) => closest.length > 0);
  if (!names) return 'Check the spelling or paste the AnTT goal.';
  return `Closest names: ${names.join(', ')}.`;
}

function closestNames({ byName, byId }: SearchIndex, word: string): string[] {
  if (word.length < MIN_SUGGESTION_LENGTH) return [];

  const folded = foldCase(word);
  const closest = new Set<string>();
  for (const name of [...byName.keys(), ...byId.keys()]) {
    if (isOneEditAway(folded, foldCase(name))) {
      closest.add(name);
    }
    if (closest.size === MAX_SUGGESTIONS) break;
  }

  // People also confuse `take-length` with `length-take`.
  const swapped = [...closest].map((name) => name.split('-').reverse().join('-'));
  return [...new Set([...closest, ...swapped.filter((name) => byName.has(name))])];
}

function foldCase(name: string): string {
  return name.toLowerCase().replaceAll('-', '_');
}

/** One letter added, missing or wrong, or two neighbours swapped. */
function isOneEditAway(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1) return false;

  let start = 0;
  while (start < left.length && left[start] === right[start]) {
    start++;
  }
  const [a, b] = [left.slice(start), right.slice(start)];

  const isAdded = a === b.slice(1);
  const isMissing = a.slice(1) === b;
  const isWrong = a.slice(1) === b.slice(1);
  const isSwapped = a[0] === b[1] && a[1] === b[0] && a.slice(2) === b.slice(2);
  return isAdded || isMissing || isWrong || isSwapped;
}

/** Names the requested words that occur nowhere in the shown results. */
export function absenceAdvice(
  absent: readonly string[],
  results: readonly SearchResult[],
): string | undefined {
  const shownWords = new Set(results.flatMap(wordsOf));
  const missing = absent.filter((word) => !shownWords.has(word));
  if (missing.length === 0) return undefined;
  const quoted = missing.map((word) => JSON.stringify(word));
  return `None of these statements contains ${quoted.join(' or ')}.`;
}

function wordsOf({ statement, instead, evidence, examples }: SearchResult): string[] {
  const text = [statement, instead?.statement, evidence?.statement, ...examples].join('\n');
  return tokens(text).flatMap((word) => [word, ...word.split('.')]);
}

/** The error for an id without a lemma, with a search that finds something. */
export function unknownId(id: string, search: Search): string {
  const full = id.trim();
  const short = lastComponent(full);
  const canChange = id.includes('.') ? ' Rattle ids can change with the Rattle revision.' : '';
  const problem = `No lemma has the id "${id}".${canChange}`;

  const hasResults = (name: string) =>
    !searchError(name) && search({ mode: QueryMode.NAME, name }).results.length > 0;
  const name = [full, short].find(hasResults);
  if (!name) return problem;

  const advice = name === full ? 'Search for it' : 'Search by short name';
  return `${problem} ${advice}: ${followUp('find', '--as', QueryMode.NAME, '--', name)}`;
}
