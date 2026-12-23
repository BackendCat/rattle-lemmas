/**
 * Counts the lemmas of the finished index for the README and the site.
 * @module
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { applicationsOf, Kind } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { ROOT } from '../../cli/paths.mts';
import { declarationsOf } from '../../cli/search/entries.mts';
import { writeJson } from '../shared/json.mts';

/** Writes `data/index/counts.json` and the sentence in `README.md`. */
export function writeCounts() {
  // A family with a declaration would count the same lemma twice.
  const cards = declarationsOf(readAllCards());
  const count = (kind: Kind) => cards.filter((card) => card.kind === kind).length;
  const tacticExamples = count(Kind.TACTIC);
  const importExamples = cards.flatMap(applicationsOf).length;
  const counts = {
    rattleImports: count(Kind.RATTLE),
    libraryLemmas: count(Kind.RATTLE_LEMMAS),
    privateRattleLemmas: count(Kind.RATTLE_PRIVATE),
    linkOnlyLemmas: count(Kind.LINK_ONLY),
    tacticExamples,
    importExamples,
    checkedExamples: tacticExamples + importExamples,
  };
  writeJson(join(ROOT, 'data/index/counts.json'), counts);

  const imports = counts.rattleImports.toLocaleString('en');
  const lemmas = `${imports} lemmas to import from Rattle, ${counts.libraryLemmas} in this library`;
  const summary = `${lemmas} and ${counts.checkedExamples} checked example proofs.`;

  const path = join(ROOT, 'README.md');
  const text = readFileSync(path, 'utf8');
  const updated = text.replace(/^.* lemmas to import from Rattle, .*$/m, summary);
  if (!updated.includes(summary)) throw new Error('Missing README counts');
  if (updated !== text) {
    writeFileSync(path, updated);
  }
}
