/**
 * The search over the index that ships with this package. Browsers use `reply.mts` instead
 * and supply the hash and the aliases themselves.
 * @module
 */

import { join } from 'node:path';
import { type Lemma, sha256 } from '../catalog/card.mts';
import { RELEASE, ROOT, readJson } from '../paths.mts';
import * as rank from './rank.mts';
import * as reply from './reply.mts';

export function createSearch(cards: Lemma[]) {
  return reply.createSearch(cards, sha256, RELEASE, readAliases());
}

/** The plain ranking, for tests and measurements that look at the cards. */
export function createQuery(cards: Lemma[]) {
  return rank.createQuery(cards, sha256, readAliases());
}

/** Re-exported names with the definitions they stand for. */
function readAliases() {
  return readJson<Record<string, string>>(join(ROOT, 'data/index/reexports.json'));
}
