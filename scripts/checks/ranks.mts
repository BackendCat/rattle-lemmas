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

/** The position from 1, or 0 when the target is not among the answers. */
export function rankOf<T>(answers: readonly T[], isTarget: (answer: T) => boolean): number {
  return answers.findIndex(isTarget) + 1;
}

export function countWithin(ranks: number[], top: number): number {
  return ranks.filter((rank) => rank > 0 && rank <= top).length;
}
