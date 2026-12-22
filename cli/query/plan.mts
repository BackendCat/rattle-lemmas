import type { Application, Lemma } from '../catalog/card.mts';
import { renamed } from '../catalog/renames.mts';
import type { Query } from '../search/rank.mts';
import { pastedGoal } from './paste.mts';
import { depthChange } from './syntax.mts';

export const maxIdentifier = 256;

// How a query is read. The answer repeats the choice in readAs.
export const QueryMode = { GOAL: 'goal', NAME: 'name', USES: 'uses' } as const;
export type QueryMode = (typeof QueryMode)[keyof typeof QueryMode];
export const modes = Object.values(QueryMode);
export const maxDepth = 64;
export const limit = 4096;
export const missing = 'Give a goal, a lemma name or definitions to search for.';
export function searchError(query: string) {
  if (!query.trim()) return missing;
  if (query.length > limit) {
    return `The query is ${query.length} characters long. The limit is ${limit}.`;
  }
  let depth = 0;
  for (const char of query) {
    depth = Math.max(0, depth + depthChange(char));
    if (depth > maxDepth) return `The goal has more than ${maxDepth} nested brackets.`;
  }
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

export function createPlanner(cards: Lemma[]) {
  const exact = new Set<string>();
  for (const card of cards) {
    exact.add(card.id);
    for (const key of lookupKeys(card)) exact.add(key);
    if ('applications' in card) for (const goal of card.applications ?? []) exact.add(goal.name);
  }

  return function plan(query: string, as?: QueryMode): Query {
    const text = query.trim();
    if (as === QueryMode.NAME || (!as && (exact.has(text) || renamed(text)))) return { name: text };
    if (!as && /^--?\w+$/.test(text)) return { name: text };
    if (as !== QueryMode.USES) {
      const goal = pastedGoal(text);
      if (!goal) return { invalid: true };
      if (
        as === QueryMode.GOAL ||
        goal.statement !== text ||
        looksLikeGoal(text) ||
        /(?:^|\s)(?:_|\?\d*)(?:$|\s)/.test(text)
      ) {
        return goal;
      }
    }
    if (!as && /^[\p{L}\p{N}_.?-]+$/u.test(text) && /[_.-]/.test(text)) return { name: text };
    return { names: text.split(/[,\s]+/).filter(Boolean) };
  };
}
