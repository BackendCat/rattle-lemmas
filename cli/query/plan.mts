import { type Application, applicationsOf, type Lemma } from '../catalog/card.mts';
import { renamed } from '../catalog/renames.mts';
import type { Query } from '../search/rank.mts';
import { pastedGoal } from './paste.mts';
import { depthChange } from './syntax.mts';

// How a query is read. The answer repeats the choice in readAs.
export const QueryMode = { GOAL: 'goal', NAME: 'name', USES: 'uses' } as const;
export type QueryMode = (typeof QueryMode)[keyof typeof QueryMode];
export const modes = Object.values(QueryMode);

export const maxQuery = 4096;
export const maxIdentifier = 256;
export const maxDepth = 64;

export const missingQuery = 'Give a goal, a lemma name or definitions to search for.';
export const unknownMode = 'Choose goal, name or uses for --as.';
export const invalidId = 'Give an id returned by find.';

export function createPlanner(cards: Lemma[]) {
  const exact = new Set<string>();
  for (const card of cards) {
    exact.add(card.id);
    for (const key of lookupKeys(card)) exact.add(key);
    for (const goal of applicationsOf(card)) exact.add(goal.name);
  }

  // An explicit mode always wins. Otherwise a known name comes first, then
  // anything that reads as a goal, then text in the form of a name.
  return function plan(query: string, mode?: QueryMode): Query {
    const text = query.trim();
    if (mode === QueryMode.NAME) return { name: text };
    if (!mode && (exact.has(text) || renamed(text) || looksLikeFlag(text))) return { name: text };

    if (mode !== QueryMode.USES) {
      const goal = pastedGoal(text);
      if (!goal) return { invalid: true };
      const isGoal = goal.statement !== text || looksLikeGoal(text) || hasHole(text);
      if (mode === QueryMode.GOAL || isGoal) return goal;
    }

    if (!mode && looksLikeName(text)) return { name: text };
    return { names: text.split(/[,\s]+/).filter(Boolean) };
  };
}

// A checked application names its example, not the declaration it uses.
export function lookupKeys(card: Lemma | Application) {
  const keys = [card.name];
  if ('module' in card) keys.push(`${card.module}.${card.name}`);
  if (!('proof' in card) && card.publicRoute) {
    const { module, name } = card.publicRoute;
    keys.push(name, `${module}.${name}`);
  }
  return new Set(keys);
}

function looksLikeFlag(text: string) {
  return /^--?\w+$/.test(text);
}

function looksLikeName(text: string) {
  return /^[\p{L}\p{N}_.?-]+$/u.test(text) && /[_.-]/.test(text);
}

// A comparison can be part of a declaration (e.g. a<b). Test exact
// names before syntax, and require spaces around ambiguous operators.
function looksLikeGoal(text: string) {
  return (
    /\u25cc/.test(text) ||
    /^[A-Z][\p{L}\p{N}_]*\s/u.test(text) ||
    /[\u2264\u2265<>][\p{L}\p{N}]/u.test(text) ||
    /\([^)]*\)/.test(text) ||
    /[\u2192\u2194\u2261\u2243:=]|->/.test(text) ||
    /(?:^|\s)(?:[\p{Sm}&|!*+-]+|\u2237|\u00ac|\/\\|\\\/)(?:\s|$)/u.test(text)
  );
}

function hasHole(text: string) {
  return /(?:^|\s)(?:_|\?\d*)(?:$|\s)/.test(text);
}

export function searchError(query: string) {
  if (!query.trim()) return missingQuery;
  if (query.length > maxQuery) {
    return `The query is ${query.length} characters long. The limit is ${maxQuery}.`;
  }

  let depth = 0;
  for (const char of query) {
    depth = Math.max(0, depth + depthChange(char));
    if (depth > maxDepth) return `The goal has more than ${maxDepth} nested brackets.`;
  }
}

export function isId(text: string) {
  return text.trim() !== '' && text.length <= maxIdentifier;
}
