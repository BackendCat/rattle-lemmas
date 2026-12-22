import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { root } from '../../cli/paths.mts';

export function writeCounts() {
  const cards = readAllCards().filter((c) => !('declaration' in c || 'library' in c));
  const count = (kind: string) => cards.filter((c) => c.kind === kind).length;
  const tactics = count('tactic');
  const applications = cards.reduce(
    (n, c) => n + ('applications' in c ? (c.applications?.length ?? 0) : 0),
    0,
  );
  const data = {
    rattleImports: count('rattle'),
    libraryLemmas: count('rattle-lemmas'),
    privateRattleLemmas: count('rattle-private'),
    linkOnlyLemmas: count('link-only'),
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
