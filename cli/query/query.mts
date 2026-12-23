/**
 * What the planner makes of the user's text, and all that the search gets to see of it.
 * @module
 */

/** How a query is read. The reply repeats the choice in `readAs`. */
export const QueryMode = { GOAL: 'goal', NAME: 'name', USES: 'uses' } as const;
export type QueryMode = (typeof QueryMode)[keyof typeof QueryMode];
export const MODES = Object.values(QueryMode);

export function isMode(value: unknown): value is QueryMode {
  return MODES.some((mode) => mode === value);
}

/** One reading of the user's text. */
export type Query = GoalQuery | NameQuery | UsesQuery;

export interface GoalQuery {
  readonly mode: typeof QueryMode.GOAL;

  /** The text reads as prose, so there is no statement to search for. */
  readonly isProse?: boolean;

  /** The goal in AnTT or ASCII spelling. */
  readonly statement?: string;

  /** Other readings of the same goal, where an unused hypothesis is an implicit parameter. */
  readonly alternatives?: readonly string[];

  /** The definitions in the goal, for callers that know them better than its text does. */
  readonly names?: readonly string[];

  /** The normalized statement with its definitions, for callers that have only the hash. */
  readonly fingerprint?: string;
}

export interface NameQuery {
  readonly mode: typeof QueryMode.NAME;

  /** The name or id of a lemma, or a part of a name. */
  readonly name: string;
}

export interface UsesQuery {
  readonly mode: typeof QueryMode.USES;

  /** Definitions that the lemma has to mention. */
  readonly names: readonly string[];
}
