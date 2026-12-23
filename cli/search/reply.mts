/**
 * The search as the command line, the MCP server and the site use it: rank the lemmas, then
 * write the reply that `find --json` prints. Nothing here needs Node.
 * @module
 */

import type { Lemma } from '../catalog/card.mts';
import type { Release } from '../paths.mts';
import { QueryMode } from '../query/plan.mts';
import type { Query } from '../query/query.mts';
import { createResolver } from '../show/resolve.mts';
import { absenceAdvice } from './advice.mts';
import { createRanking, type Sha256 } from './rank.mts';
import { type SearchResult, toSearchResult } from './result.mts';

/** The JSON of `find` and `find_lemma`. */
export interface SearchReply extends Release {
  /** How the query was read, so that callers can choose another mode. */
  readonly readAs: QueryMode;

  readonly results: SearchResult[];
  readonly message?: string;
}

export type Search = (query: Query) => SearchReply;

export function createReplies(
  cards: Lemma[],
  sha256: Sha256,
  release: Release,
  reexports?: Readonly<Record<string, string>>,
  unlisted?: Readonly<Record<string, readonly string[]>>,
): Search {
  const rank = createRanking(cards, sha256, reexports, unlisted);
  const resolve = createResolver(cards);

  return (query) => {
    const { hits, message, absent = [] } = rank(query);
    const results = hits.map((hit) => toSearchResult(hit, query, resolve(hit)));
    return searchReply(release, query, results, message ?? absenceAdvice(absent, results));
  };
}

export function searchReply(
  { version, rattleCommit }: Release,
  query: Query,
  results: SearchResult[],
  message?: string,
): SearchReply {
  return { version, rattleCommit, readAs: modeOf(query), results, ...(message && { message }) };
}

function modeOf({ name, statement, invalid }: Query): QueryMode {
  if (name) return QueryMode.NAME;
  return statement || invalid ? QueryMode.GOAL : QueryMode.USES;
}
