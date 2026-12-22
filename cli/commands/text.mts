import { Kind } from '../catalog/card.mts';
import type { fields } from '../show/output.mts';
import { followUp } from '../show/shell.mts';

type Lemma = ReturnType<typeof fields> & {
  examples: string[];
  renamedFrom?: string;
  importFile?: string;
};

// Search results stay short. A guide from show has setup steps, so it
// prints whole files to save.
export function lemmaText(lemma: Lemma) {
  const isGuide = 'steps' in lemma;
  return [
    ...summary(lemma),
    ...replacement(lemma),
    ...(isGuide && lemma.related
      ? [`  Related proof: ${followUp('show', '--', lemma.related)}`]
      : []),
    ...evidence(lemma, isGuide),
    ...(isGuide ? filesToSave(lemma) : importsToPaste(lemma)),
  ].join('\n');
}

function summary({ id, kind, checked, statement, examples, renamedFrom }: Lemma) {
  const lines = renamedFrom ? [`${renamedFrom} was renamed to ${id}.`] : [];
  lines.push(`${id}   ${kind}, ${availability(kind, checked)}`);
  // The example of a tactic already opens with its statement.
  if (kind !== Kind.TACTIC || examples.length === 0) {
    lines.push(`  ${statement ?? 'See the source for the statement.'}`);
  }
  return lines;
}

function availability(kind: Kind, checked: boolean) {
  if (checked) return 'checked';
  return kind === Kind.RATTLE ? 'import' : 'no public import';
}

function replacement({ instead }: Lemma) {
  if (!instead) return [];
  const lines = [`  Use ${instead.id} instead.`];
  if (instead.statement) lines.push(`  ${instead.statement}`);
  return lines;
}

function evidence({ evidence, statement }: Lemma, isGuide: boolean) {
  if (!evidence) return [];
  const warning = evidence.warning ? `. ${evidence.warning}` : '';
  const lines = [`  Evidence from ${evidence.id}${warning}`];
  if (evidence.application) {
    lines.push('  Checked application');
  } else if (isGuide && evidence.statement !== statement) {
    lines.push(`  ${evidence.statement ?? 'See the witness source.'}`);
  }
  return lines;
}

function filesToSave(lemma: Lemma) {
  const files = proofs(lemma);
  const imports = importLines(lemma);
  if (lemma.importFile) {
    files.unshift(lemma.importFile);
  } else if (files.length === 0 && imports.length > 0) {
    files.push(imports.join('\n'));
  }

  return files.flatMap((file, i) => [
    `\n${i === 0 ? 'Save' : 'Or save'} as src/Lib.antt in project Consumer`,
    file,
  ]);
}

function importsToPaste(lemma: Lemma) {
  const lines = proofs(lemma).map((proof) => `\n${proof}`);
  // A replacement tactic has its own example, printed by show.
  if (lines.length === 0 && !lemma.instead?.id.startsWith('tactic.')) {
    lines.push(...importLines(lemma).map((line) => `  ${line}`));
  }
  if (lemma.moduleParameters) lines.push(`  Needs module parameters ${lemma.moduleParameters}`);
  return lines;
}

function proofs({ evidence, examples }: Lemma) {
  return evidence?.application ? [evidence.application] : [...examples];
}

function importLines({ instead, imports }: Lemma) {
  return instead?.imports ?? imports;
}
