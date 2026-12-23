/**
 * How the search checks count: where the wanted answer stands, how often it is on top, and
 * which queries lost it since the last record.
 * @module
 */

/** One row of the published search quality. */
export interface Measurement {
  label: string;
  outcomes: Outcome[];

  /** How many lemmas share their query with another one. */
  sharing?: number;
}

/** Whether one query found its lemma. */
export interface Outcome {
  /** The lemma that was searched for, or the reviewed goal. */
  id: string;

  isFirst: boolean;
  isInFive: boolean;
}

export interface RankedQuery {
  id: string;

  /** From `rankOf`. */
  rank: number;
}

/** What the search returned for the query made from one lemma. */
export interface LemmaQuery {
  id: string;

  /** The lemmas with the same query, this one included. */
  sharers: ReadonlySet<string>;

  /** The ids of the results, best first. */
  answers: readonly string[];
}

/** A line of `data/search/misses.jsonl`. A query that finds its lemma everywhere has no misses. */
export interface MissRecord {
  id: string;
  misses: string[];
}

export function measure(label: string, queries: readonly RankedQuery[]): Measurement {
  if (queries.length === 0) throw new Error(`No queries for ${label}`);
  const outcomes = queries.map(({ id, rank }) => ({
    id,
    isFirst: rank === 1,
    isInFive: rank > 0 && rank <= 5,
  }));
  return { label, outcomes };
}

/**
 * Lemmas with one query are one question, so any of them is a right first result. The top
 * five has to contain the lemma itself, unless other sharers fill it.
 */
export function measureShared(label: string, queries: readonly LemmaQuery[]): Measurement {
  if (queries.length === 0) throw new Error(`No queries for ${label}`);
  return {
    label,
    outcomes: queries.map((query) => ({
      id: query.id,
      isFirst: query.sharers.has(query.answers[0]),
      isInFive: isInTopFive(query),
    })),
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

/** One record per query, sorted by id, so that a diff shows what was won and lost. */
export function recordMisses(measurements: readonly Measurement[]): MissRecord[] {
  const missesById = new Map<string, string[]>();
  for (const { label, outcomes } of measurements) {
    for (const { id, isFirst, isInFive } of outcomes) {
      const misses = missesById.get(id) ?? [];
      if (!isFirst) {
        misses.push(`${label}, first`);
      }
      if (!isInFive) {
        misses.push(`${label}, top five`);
      }
      missesById.set(id, misses);
    }
  }
  const sortedIds = [...missesById.keys()].sort();
  return sortedIds.map((id) => ({ id, misses: missesById.get(id) ?? [] }));
}

/** The misses that are new for a recorded query. A query without a record has nothing to lose. */
export function lostSince(
  recorded: readonly MissRecord[],
  current: readonly MissRecord[],
): MissRecord[] {
  const missesById = new Map(recorded.map(({ id, misses }) => [id, misses]));
  return current
    .map(({ id, misses }) => {
      const oldMisses = missesById.get(id);
      return { id, misses: oldMisses ? misses.filter((miss) => !oldMisses.includes(miss)) : [] };
    })
    .filter(({ misses }) => misses.length > 0);
}
