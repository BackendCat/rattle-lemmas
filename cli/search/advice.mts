import type { Lemma } from '../catalog/card.mts';
import { renamed } from '../catalog/renames.mts';
import { QueryMode } from '../query/plan.mts';
import { tokens } from '../query/syntax.mts';
import type { result } from '../show/output.mts';
import { followUp } from '../show/shell.mts';
import { lexical } from './entries.mts';
import type { Query } from './rank.mts';

// What to try after a search without results.
export function adviceForMiss(
  input: Query,
  byName: ReadonlyMap<string, unknown>,
  byId: ReadonlyMap<string, Lemma>,
) {
  const term = input.name ?? (input.names?.length === 1 ? input.names[0] : undefined);
  const text = input.statement ?? term;
  if ((term && input.names && !lexical(term)) || (text && !/[\p{L}\p{N}]/u.test(text))) {
    return 'Include the operands of the operator in a goal or search for a definition.';
  }
  if (input.statement) {
    return (
      'Nothing in the index matches this goal. Try fewer premises or search by definition. ' +
      'Report a missing lemma: https://github.com/BackendCat/rattle-lemmas/issues/new/choose'
    );
  }
  if (!term) return 'Try fewer definition names or paste the AnTT goal.';
  if (input.names && (byName.has(term) || byId.has(renamed(term)?.new ?? term))) {
    return `No match as a definition. Try ${followUp('find', '--as', QueryMode.NAME, '--', term)}`;
  }

  const suggestions = closestNames(term, byName, byId);
  const hint =
    suggestions.length > 0
      ? `Closest names: ${suggestions.join(', ')}.`
      : 'Check the spelling or paste the AnTT goal.';
  if (input.names) return `No statement uses "${term}". ${hint}`;
  return `No lemma is called "${term}". ${hint}`;
}

function closestNames(
  term: string,
  byName: ReadonlyMap<string, unknown>,
  byId: ReadonlyMap<string, Lemma>,
) {
  const fold = (value: string) => value.toLowerCase().replaceAll('-', '_');
  const wanted = fold(term);
  if (wanted.length < 4) return [];

  const suggestions = new Set<string>();
  for (const key of [...byName.keys(), ...byId.keys()]) {
    if (isOneEditAway(wanted, fold(key))) suggestions.add(key);
    if (suggestions.size === 3) break;
  }
  for (const key of [...suggestions]) {
    const reversed = key.split('-').reverse().join('-');
    if (byName.has(reversed)) suggestions.add(reversed);
  }
  return [...suggestions];
}

// One insertion, deletion, replacement or adjacent transposition.
function isOneEditAway(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (b.length > a.length) return b.slice(i + 1) === a.slice(i);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}

// Names the requested words that occur nowhere in the shown results.
export function absenceMessage(absent: string[], results: ReturnType<typeof result>[]) {
  const shown = new Set<string>();
  for (const { statement, instead, evidence, examples } of results) {
    const text = [statement, instead?.statement, evidence?.statement, ...examples].join('\n');
    for (const word of tokens(text)) {
      shown.add(word);
      for (const part of word.split('.')) shown.add(part);
    }
  }

  const missing = absent.filter((word) => !shown.has(word)).map((word) => JSON.stringify(word));
  if (missing.length === 0) return;
  return `None of these statements contains ${missing.join(' or ')}.`;
}
