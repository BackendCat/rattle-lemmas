/**
 * One result of `find`: the lemma as a list shows it, and what it has in common with the query.
 * @module
 */

import { renamed, renameNotice } from '../catalog/renames.mts';
import type { Query } from '../query/query.mts';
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
    ...renameNotice(renamed(query.name ?? '')),
  };
}

function matchLabel(hit: Hit, query: Query): MatchLabel {
  if (query.name) return MatchLabel.NAME;

  const { statement } = hit.application ?? hit;
  if (isSameText(query.statement, statement)) return MatchLabel.SAME;
  return hit.match === Match.NAMES ? MatchLabel.USES : MatchLabel.SIMILAR;
}

function isSameText(goal: string | undefined, statement: string | null): boolean {
  if (!goal || !statement) return false;
  return normalizeQuery(goal) === normalizeQuery(statement);
}
