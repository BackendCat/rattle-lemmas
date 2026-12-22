/**
 * The search over the index that ships with this package. Browsers use `reply.mts` instead
 * and supply the hash and the re-exports themselves.
 * @module
 */

import { join } from 'node:path';
import { type Lemma, sha256 } from '../catalog/card.mts';
import { RELEASE, ROOT, readJson } from '../paths.mts';
import { createRanking, type Hit, type Query } from './rank.mts';
import { createReplies, type Search } from './reply.mts';

export function createSearch(cards: Lemma[]): Search {
  return createReplies(cards, sha256, RELEASE, readReexports());
}

/** Only the ranked cards, for tests and measurements. */
export function createQuery(cards: Lemma[]): (query: Query) => Hit[] {
  const rank = createRanking(cards, sha256, readReexports());
  return (query) => rank(query).hits;
}

/** Re-exported names with the definitions they stand for. */
function readReexports() {
  return readJson<Record<string, string>>(join(ROOT, 'data/index/reexports.json'));
}
