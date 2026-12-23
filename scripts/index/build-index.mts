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
import { addEvidence, indexEcosystem } from './index-ecosystem.mts';
import { addExamples, writeIndex } from './index-files.mts';
import { indexUpstream } from './index-upstream.mts';
import { indexRegistry, linkFamilies } from './registry.mts';

if (import.meta.main) {
  buildIndex();
}

/**
 * Each step that returns something leaves its input alone, and each step that adds to the
 * cards returns nothing. Only the names in `uses` come later, in `writeIndex`, from the compiler.
 *
 * @returns the definition behind each public name, from the compiler.
 */
export function buildIndex(): Map<string, string> {
  setupLibrary();

  const inventory = indexUpstream();
  const { cards: declarations } = inventory;
  const families = indexEcosystem(declarations);
  addEvidence(declarations, families);

  const registry = indexRegistry(declarations, families);
  linkFamilies(families, registry);

  const answers = checkedAnswers(declarations, registry);
  addExamples(declarations, families, registry, answers);

  const bindings = writeIndex(inventory, families, registry, answers);
  writeCounts();
  return bindings;
}
