import { join } from 'node:path';
import { type Lemma, sha256 } from '../catalog/card.mts';
import { readJson, release, root } from '../paths.mts';
import { createQuery as createRanked } from './rank.mts';
import { createSearch as createReplies } from './reply.mts';

export function createQuery(cards: Lemma[]) {
  return createRanked(cards, sha256, reexports());
}

export function createSearch(cards: Lemma[]) {
  return createReplies(cards, sha256, release, reexports());
}

function reexports() {
  return readJson<Record<string, string>>(join(root, 'data/index/reexports.json'));
}
