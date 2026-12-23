/**
 * Decides what the user's text is: a goal, the name of a lemma, or a list of definitions.
 * `search/rank.mts` ranks the lemmas for that query.
 * @module
 */

import {
  type Application,
  applicationsOf,
  isAnswer,
  type Lemma,
  qualifiedName,
} from '../catalog/card.mts';
import { renamed } from '../catalog/renames.mts';
import { depthChange, lastComponent } from '../catalog/syntax.mts';
import { readGoal } from './paste.mts';
import type { Query } from './query.mts';

/** How a query is read. The reply repeats the choice in `readAs`. */
export const QueryMode = { GOAL: 'goal', NAME: 'name', USES: 'uses' } as const;
export type QueryMode = (typeof QueryMode)[keyof typeof QueryMode];
export const MODES = Object.values(QueryMode);

export function isMode(value: unknown): value is QueryMode {
  return MODES.some((mode) => mode === value);
}

/** Limits in characters and open brackets. They bound the time that one query can take. */
export const MAX_QUERY_LENGTH = 4096;
export const MAX_ID_LENGTH = 256;
export const MAX_NESTING = 64;

export const MISSING_QUERY = 'Give a goal, a lemma name or definitions to search for.';
export const UNKNOWN_MODE = 'Choose goal, name or uses for --as.';
export const INVALID_ID = 'Give an id returned by find.';

const GOAL_SIGNS = [
  /\u25cc/, // The operand of a mixfix name
  /^[A-Z][\p{L}\p{N}_]*\s/u, // A predicate with arguments
  /[\u2264\u2265<>][\p{L}\p{N}]/u, // A comparison without spaces
  /\([^)]*\)/, // Parentheses
  /[\u2192\u2194\u2261\u2243:=]|->/, // An arrow, an equation or a type
  /(?:^|\s)(?:[\p{Sm}&|!*+-]+|\u2237|\u00ac|\/\\|\\\/)(?:\s|$)/u, // An operator between spaces
  /(?:^|\s)(?:_|\?\d*)(?:\s|$)/, // A hole
];

/** Without a mode the planner guesses. */
export type Planner = (text: string, mode?: QueryMode) => Query;

/** @param exported - The other public names of Rattle, each with its module. */
export function createPlanner(cards: readonly Lemma[], exported: readonly string[] = []): Planner {
  const known: KnownNames = {
    lemmas: new Set(cards.flatMap(allNamesOf)),
    exported: new Set(exported.flatMap((name) => [name, lastComponent(name)])),
  };

  return (text, mode) => {
    const query = text.trim();
    switch (mode) {
      case QueryMode.GOAL:
        return readGoal(query);
      case QueryMode.NAME:
        return { name: query };
      case QueryMode.USES:
        return listDefinitions(query);
      case undefined:
        return guess(query, known);
    }
  };
}

interface KnownNames {
  readonly lemmas: ReadonlySet<string>;

  /** With their module and without. */
  readonly exported: ReadonlySet<string>;
}

/** Tries the readings in order. A known name goes first, because `a<b` reads like a goal too. */
function guess(text: string, { lemmas, exported }: KnownNames): Query {
  if (lemmas.has(text) || renamed(text)) return { name: text };

  // No goal or definition looks like a flag.
  if (/^--?\w+$/.test(text)) return { name: text };

  // A short one can also be a definition or, without letters, an operator.
  const isExported = exported.has(text);
  if (isExported && text.includes('.')) return { name: text };

  const goal = readGoal(text);
  if (goal.statement !== text || GOAL_SIGNS.some((sign) => sign.test(text))) {
    return isExported && /\p{L}/u.test(text) ? { name: text } : goal;
  }

  const isCompoundName = /^[\p{L}\p{N}_.?-]+$/u.test(text) && /[_.-]/.test(text);
  return isCompoundName ? { name: text } : listDefinitions(text);
}

function listDefinitions(text: string): Query {
  return { names: text.split(/[,\s]+/).filter(Boolean) };
}

function allNamesOf(card: Lemma): string[] {
  const examples = applicationsOf(card).map(({ name }) => name);
  return [card.id, ...lookupKeys(card), ...examples];
}

/** The names that lead to a card. An example answers to its own name, not to the lemma's. */
export function lookupKeys(card: Lemma | Application): Set<string> {
  const keys = new Set([card.name, qualifiedName(card)]);
  if (!isAnswer(card) && card.publicRoute) {
    const { module, name } = card.publicRoute;
    keys.add(name).add(`${module}.${name}`);
  }
  return keys;
}

/** Says why a text cannot be searched for. */
export function searchError(text: string): string | undefined {
  if (!text.trim()) return MISSING_QUERY;
  if (text.length > MAX_QUERY_LENGTH) {
    return `The query is ${text.length} characters long. The limit is ${MAX_QUERY_LENGTH}.`;
  }

  let depth = 0;
  for (const character of text) {
    depth = Math.max(0, depth + depthChange(character));
    if (depth > MAX_NESTING) return `The goal has more than ${MAX_NESTING} nested brackets.`;
  }
  return undefined;
}

export function isId(text: string): boolean {
  return text.trim() !== '' && text.length <= MAX_ID_LENGTH;
}
