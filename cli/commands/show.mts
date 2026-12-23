/**
 * `show`: print everything about one lemma that it takes to use it in a project.
 * @module
 */

import { Kind, type Source } from '../catalog/card.mts';
import { readIndex } from '../catalog/read-index.mts';
import { INVALID_ID, isId } from '../query/plan.mts';
import { unknownId } from '../search/advice.mts';
import { createSearch } from '../search/search.mts';
import { type Guide, installedShow } from '../show/show.mts';
import { type Options, UsageError } from './options.mts';
import { guideText } from './text.mts';

export function show({ words, json }: Options) {
  const [id] = words;
  if (words.length !== 1 || !isId(id)) throw new UsageError(INVALID_ID);

  const cards = readIndex();
  const showGuide = installedShow(cards);

  const guide = showGuide(id);
  if (!guide) throw new UsageError(unknownId(id, createSearch(cards)));

  console.log(json ? JSON.stringify(guide) : [guideText(guide), ...directions(guide)].join('\n'));
}

function directions({ kind, requires, steps, project, sources, evidence, exampleSources }: Guide) {
  const lines: string[] = [];

  if (requires) {
    lines.push('', requires);
  }
  if (steps.length > 0) {
    lines.push('', ...steps, 'Merge into antt-project.json', JSON.stringify(project, null, 2));
  }

  const [source] = sources;
  if (source) {
    lines.push(sourceLink(source));
  }

  const [witness] = evidence?.sources ?? [];
  if (witness) {
    lines.push(`Witness ${sourceLink(witness)}`);
  }

  for (const [i, { copiedFrom, sources }] of exampleSources.entries()) {
    // A tactic has a single example, and its source is the link above.
    if (copiedFrom && kind !== Kind.TACTIC) {
      lines.push(`Example ${i + 1} from ${copiedFrom} ${sourceLink(sources[0])}`);
    }
  }

  return lines;
}

function sourceLink({ repo, commit, path, line }: Source): string {
  return `https://github.com/${repo}/blob/${commit}/${path}#L${line}`;
}
