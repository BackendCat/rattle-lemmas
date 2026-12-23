/**
 * The search over the index that ships with this package. Browsers use `reply.mts` instead
 * and supply the hash and the names themselves.
 * @module
 */

import { join } from 'node:path';
import type { Lemma } from '../catalog/card.mts';
import { sha256 } from '../catalog/fingerprint.mts';
import { RELEASE, ROOT, readJson } from '../paths.mts';
import { createPlanner, type Planner } from '../query/plan.mts';
import type { Query } from '../query/query.mts';
import { createRanking, type Hit } from './rank.mts';
import { createReplies, type Search } from './reply.mts';

/** Reads the user's text, with the public names of Rattle at hand. */
export function installedPlanner(cards: readonly Lemma[]): Planner {
  const unlisted = Object.entries(readUnlisted()).flatMap(([module, names]) =>
    names.map((name) => `${module}.${name}`),
  );
  return createPlanner(cards, [...unlisted, ...Object.keys(readReexports())]);
}

export function createSearch(cards: Lemma[]): Search {
  return createReplies(cards, sha256, RELEASE, readReexports(), readUnlisted());
}

/** Only the ranked cards, for tests and measurements. */
export function createQuery(cards: Lemma[]): (query: Query) => Hit[] {
  const rank = createRanking(cards, sha256, readReexports());
  return (query) => rank(query).hits;
}

/** Re-exported names with the definitions and lemmas they stand for. */
function readReexports() {
  return readJson<Record<string, string>>(join(ROOT, 'data/index/reexports.json'));
}

/** The public names of Rattle that no lemma has, by module. */
function readUnlisted() {
  return readJson<Record<string, string[]>>(join(ROOT, 'data/index/names.json'));
}
