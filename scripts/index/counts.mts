import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Kind } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { root } from '../../cli/paths.mts';

export function writeCounts() {
  const cards = readAllCards().filter((c) => !('declaration' in c || 'library' in c));
  const count = (kind: Kind) => cards.filter((c) => c.kind === kind).length;
  const tactics = count(Kind.TACTIC);
  const applications = cards.reduce(
    (n, c) => n + ('applications' in c ? (c.applications?.length ?? 0) : 0),
    0,
  );
  const data = {
    rattleImports: count(Kind.RATTLE),
    libraryLemmas: count(Kind.RATTLE_LEMMAS),
    privateRattleLemmas: count(Kind.RATTLE_PRIVATE),
    linkOnlyLemmas: count(Kind.LINK_ONLY),
    tacticExamples: tactics,
    importExamples: applications,
    checkedExamples: tactics + applications,
  };
  writeFileSync(join(root, 'data/index/counts.json'), `${JSON.stringify(data, null, 2)}\n`);
  const summary =
    data.rattleImports.toLocaleString('en') +
    ' lemmas to import from Rattle, ' +
    data.libraryLemmas +
    ' in this library and ' +
    data.checkedExamples +
    ' checked example proofs.';
  const path = join(root, 'README.md');
  const text = readFileSync(path, 'utf8');
  const updated = text.replace(/^.* lemmas to import from Rattle, .*$/m, summary);
  if (!updated.includes(summary)) throw new Error('Missing README counts');
  if (updated !== text) writeFileSync(path, updated);
}
