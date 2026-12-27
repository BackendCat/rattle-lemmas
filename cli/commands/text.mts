/**
 * Lemmas as plain text. `find` keeps its results short enough to compare, and `show` prints
 * complete files to save.
 * @module
 */

import { isTacticId, Kind } from '../catalog/card.mts';
import type { SearchResult } from '../search/result.mts';
import type { Evidence, LemmaSummary, Listing } from '../show/output.mts';
import { followUp } from '../show/shell.mts';
import type { Guide } from '../show/show.mts';
import { Command } from './options.mts';

export function resultText(result: SearchResult): string {
  const { evidence, instead, moduleParameters } = result;
  const lines = [...headline(result), ...replacement(result), ...evidenceLines(evidence)];

  const proofs = proofsOf(result);
  // `show` prints the example of a tactic, which has no import to paste.
  const isTacticElsewhere = instead !== undefined && isTacticId(instead.id);
  if (proofs.length > 0) {
    lines.push(...proofs.map((proof) => `\n${proof}`));
  } else if (!isTacticElsewhere) {
    lines.push(...importsOf(result).map((line) => `  ${line}`));
  }
  if (moduleParameters) {
    lines.push(`  Needs module parameters ${moduleParameters}`);
  }

  return lines.join('\n');
}

export function guideText(guide: Guide): string {
  const { related, evidence, statement } = guide;

  const lines = [...headline(guide), ...replacement(guide)];
  if (related) {
    lines.push(`  Related proof: ${followUp(Command.SHOW, '--', related)}`);
  }

  lines.push(...evidenceLines(evidence));
  if (evidence && !evidence.application && evidence.statement !== statement) {
    lines.push(`  ${evidence.statement ?? 'See the witness source.'}`);
  }

  if (guide.instead && isTacticId(guide.instead.id)) {
    lines.push(`  Example: ${followUp(Command.SHOW, '--', guide.instead.id)}`);
    const { imports } = guide.instead;
    if (imports.length) lines.push('  The example uses these imports.', ...imports);
    return lines.join('\n');
  }

  for (const [i, file] of filesOf(guide).entries()) {
    lines.push(`\n${i === 0 ? 'Save' : 'Or save'} as src/Lib.antt in project Consumer`, file);
  }

  return lines.join('\n');
}

function headline(lemma: SearchResult | Guide): string[] {
  const { id, kind, statement, notice, examples, renamedFrom } = lemma;
  const lines = [`${id}   ${kind}, ${availability(lemma)}`];

  if (renamedFrom) {
    lines.unshift(`${renamedFrom} was renamed to ${id}.`);
  }
  // The example of a tactic already contains the statement.
  if (kind !== Kind.TACTIC || examples.length === 0) {
    lines.push(`  ${statement ?? 'See the source for the statement.'}`);
  }
  if (notice) {
    lines.push(`  ${notice}`);
  } else if (kind === Kind.RATTLE_PRIVATE) {
    lines.push(
      '  This excerpt may depend on assumptions in the surrounding proof. Check the source.',
    );
  }

  return lines;
}

function availability({ checked, kind, notice }: LemmaSummary): string {
  if (checked) return 'checked';
  if (kind === Kind.RATTLE_PRIVATE && notice) return 'no standalone import';
  return kind === Kind.RATTLE ? 'import' : 'no public import';
}

function replacement({ instead }: LemmaSummary): string[] {
  if (!instead) return [];
  const line = `  Use ${instead.id} instead.`;
  return instead.statement ? [line, `  ${instead.statement}`] : [line];
}

function evidenceLines(evidence: Evidence | undefined): string[] {
  if (!evidence) return [];
  const { id, warning, application } = evidence;
  const line = `  Evidence from ${id}${warning ? `. ${warning}` : ''}`;
  return application ? [line, '  Checked application'] : [line];
}

/** An import with nothing around it is a complete file too. */
function filesOf(guide: Guide): string[] {
  const proofs = proofsOf(guide);
  const imports = importsOf(guide);

  if (guide.importFile) return [guide.importFile, ...proofs];
  if (proofs.length > 0 || imports.length === 0) return proofs;
  return [imports.join('\n')];
}

function proofsOf({ evidence, examples }: Listing | Guide): string[] {
  return evidence?.application ? [evidence.application] : examples;
}

function importsOf({ instead, imports }: LemmaSummary): string[] {
  return instead?.imports ?? imports;
}
