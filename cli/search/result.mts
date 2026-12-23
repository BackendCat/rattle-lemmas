/**
 * One result of `find`: the lemma as a list shows it, and what it has in common with the query.
 * @module
 */

import { renamed, renameNotice } from '../catalog/renames.mts';
import { type Query, QueryMode } from '../query/query.mts';
import { normalizeQuery } from '../query/spelling.mts';
import { type Listing, toListing } from '../show/output.mts';
import type { Resolution } from '../show/resolve.mts';
import { Match } from './match.mts';
import type { Hit } from './rank.mts';

export interface SearchResult extends Listing {
  readonly match: MatchLabel;

  /** The old name in the query, for a lemma that has a new one. */
  readonly renamedFrom?: string;
}

/** What a result has in common with the query. */
export const MatchLabel = { NAME: 'name', SAME: 'same', SIMILAR: 'similar', USES: 'uses' } as const;
export type MatchLabel = (typeof MatchLabel)[keyof typeof MatchLabel];

export function toSearchResult(hit: Hit, query: Query, resolution: Resolution): SearchResult {
  return {
    ...toListing(resolution, hit.application),
    match: matchLabel(hit, query),
    ...renameNotice(query.mode === QueryMode.NAME ? renamed(query.name) : undefined),
  };
}

function matchLabel(hit: Hit, query: Query): MatchLabel {
  switch (query.mode) {
    case QueryMode.NAME:
      return MatchLabel.NAME;
    case QueryMode.USES:
      return MatchLabel.USES;
    case QueryMode.GOAL:
      if (isSameText(query.statement, (hit.application ?? hit).statement)) {
        return MatchLabel.SAME;
      }
      return hit.match === Match.NAMES ? MatchLabel.USES : MatchLabel.SIMILAR;
  }
}

function isSameText(goal: string | undefined, statement: string | null): boolean {
  if (!goal || !statement) return false;
  return normalizeQuery(goal) === normalizeQuery(statement);
}
