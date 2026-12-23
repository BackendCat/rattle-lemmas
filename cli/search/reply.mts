/**
 * The search as the command line, the MCP server and the site use it: rank the lemmas, then
 * write the reply that `find --json` prints. Nothing here calls Node, because the site runs
 * it in a browser worker with a `sha256` of its own.
 * @module
 */

import type { Lemma } from '../catalog/card.mts';
import type { Release } from '../paths.mts';
import type { Query, QueryMode } from '../query/query.mts';
import { createResolver } from '../show/resolve.mts';
import { absenceAdvice } from './advice.mts';
import { createRanking, type Sha256 } from './rank.mts';
import { type SearchResult, toSearchResult } from './result.mts';

/** The JSON of `find` and `find_lemma`. */
export interface SearchReply extends Release {
  /** How the query was read, so that callers can choose another mode. */
  readonly readAs: QueryMode;

  readonly results: SearchResult[];

  /** Absent when there are none. */
  readonly equalMatchesNotShown?: number;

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
    const { hits, equalMatchesNotShown, message, reading = query, absent = [] } = rank(query);
    const results = hits.map((hit) => toSearchResult(hit, reading, resolve(hit)));
    return searchReply(release, query, {
      results,
      equalMatchesNotShown,
      message: [message, absenceAdvice(absent, results)].filter(Boolean).join(' '),
    });
  };
}

export function searchReply(
  { version, rattleCommit }: Release,
  query: Query,
  {
    results,
    equalMatchesNotShown,
    message,
  }: Pick<SearchReply, 'results' | 'equalMatchesNotShown' | 'message'>,
): SearchReply {
  return {
    version,
    rattleCommit,
    readAs: query.mode,
    results,
    ...(equalMatchesNotShown && { equalMatchesNotShown }),
    ...(message && { message }),
  };
}
