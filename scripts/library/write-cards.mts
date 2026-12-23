/**
 * Writes a card to `data/cards` for every lemma in `src/`, after adding the re-exports of
 * renamed lemmas to `src/` and having AnTT accept the library.
 *
 * @example
 * ```sh
 * npx tsx scripts/library/write-cards.mts
 * ```
 * @module
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../../cli/paths.mts';
import { setupLibrary } from '../../cli/setup/setup.mts';
import { indexEcosystem } from '../index/index-ecosystem.mts';
import { indexUpstream } from '../index/index-upstream.mts';
import { checkedCards } from '../index/registry.mts';
import { writeRenames } from '../release/public.mts';
import { writeJson } from '../shared/json.mts';

setupLibrary();
writeRenames(ROOT);

const { cards } = indexUpstream();
const registry = checkedCards(cards, indexEcosystem(cards));
const directory = join(ROOT, 'data/cards');
mkdirSync(directory, { recursive: true });
for (const card of registry) {
  writeJson(join(directory, `${card.id}.json`), card);
}
