/**
 * How the search checks count: where the wanted answer stands, and how often it is on top.
 * @module
 */

/** One row of the published search quality. */
export interface Measurement {
  label: string;
  first: number;
  five: number;
  total: number;

  /** How many lemmas share their query with another one. */
  sharing?: number;
}

/** What the search returned for the query made from one lemma. */
export interface LemmaQuery {
  id: string;

  /** The lemmas with the same query, this one included. */
  sharers: ReadonlySet<string>;

  /** The ids of the results, best first. */
  answers: readonly string[];
}

export function measure(label: string, ranks: number[]): Measurement {
  if (ranks.length === 0) throw new Error(`No queries for ${label}`);
  return {
    label,
    first: countWithin(ranks, 1),
    five: countWithin(ranks, 5),
    total: ranks.length,
  };
}

/**
 * Lemmas with one query are one question, so any of them is a right first result. The top
 * five has to contain the lemma itself, unless other sharers fill it.
 */
export function measureShared(label: string, queries: readonly LemmaQuery[]): Measurement {
  if (queries.length === 0) throw new Error(`No queries for ${label}`);
  return {
    label,
    first: queries.filter(({ sharers, answers }) => sharers.has(answers[0])).length,
    five: queries.filter(isInTopFive).length,
    total: queries.length,
    sharing: queries.filter(({ sharers }) => sharers.size > 1).length,
  };
}

export function isInTopFive({ id, sharers, answers }: LemmaQuery): boolean {
  const isFilledBySharers = answers.length === 5 && answers.every((answer) => sharers.has(answer));
  return answers.includes(id) || isFilledBySharers;
}

/** The position from 1, or 0 when the target is not among the answers. */
export function rankOf<T>(answers: readonly T[], isTarget: (answer: T) => boolean): number {
  return answers.findIndex(isTarget) + 1;
}

export function countWithin(ranks: number[], top: number): number {
  return ranks.filter((rank) => rank > 0 && rank <= top).length;
}
