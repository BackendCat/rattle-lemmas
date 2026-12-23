/**
 * Rebuilds the search index from the pinned Rattle checkout, the reviewed families and the
 * library, then checks it against the AnTT compiler. A failed check exits with an error and
 * leaves the new area files in place.
 *
 * Writes `data/index` and the counts in `README.md`.
 *
 * @example
 * npx tsx scripts/index/build-index.mts
 * @module
 */

import { setupLibrary } from '../../cli/setup/setup.mts';
import { checkedAnswers } from './answers.mts';
import { writeCounts } from './counts.mts';
import { indexEcosystem } from './index-ecosystem.mts';
import { writeIndex } from './index-files.mts';
import { indexUpstream } from './index-upstream.mts';
import { indexRegistry } from './registry.mts';

if (import.meta.main) buildIndex();

/** Returns the definition behind each public name, from the compiler. */
export function buildIndex(): Map<string, string> {
  setupLibrary();

  const inventory = indexUpstream();
  const { cards: declarations } = inventory;
  const families = indexEcosystem(declarations);
  const registry = indexRegistry(declarations, families);
  const answers = checkedAnswers(declarations, registry);

  const bindings = writeIndex(inventory, families, registry, answers);
  writeCounts();
  return bindings;
}
