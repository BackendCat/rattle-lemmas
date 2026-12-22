import { Kind, type Source } from '../catalog/card.mts';
import { readIndex } from '../catalog/read-index.mts';
import { maxIdentifier } from '../query/plan.mts';
import { createSearch } from '../search/search.mts';
import { installedShow, unknownId } from '../show/show.mts';
import { type Options, UsageError } from './options.mts';
import { lemmaText } from './text.mts';

export function show({ words, json }: Options) {
  const [id] = words;
  if (words.length !== 1 || !id.trim() || id.length > maxIdentifier) {
    throw new UsageError('Give an id returned by find.');
  }

  const cards = readIndex();
  const guide = installedShow(cards)(id);
  if (!guide) throw new UsageError(unknownId(id, createSearch(cards)));
  console.log(json ? JSON.stringify(guide) : guideText(guide));
}

type Guide = NonNullable<ReturnType<ReturnType<typeof installedShow>>>;

function guideText(guide: Guide) {
  const { requires, steps, project, sources, evidence } = guide;
  const lines = [lemmaText(guide)];
  if (requires) lines.push(`\n${requires}`);
  if (steps.length > 0) {
    lines.push('', ...steps, 'Merge into antt-project.json', JSON.stringify(project, null, 2));
  }

  if (sources.length > 0) lines.push(sourceLink(sources[0]));
  if (evidence?.sources.length) lines.push(`Witness ${sourceLink(evidence.sources[0])}`);
  if (guide.kind !== Kind.TACTIC) lines.push(...exampleCredits(guide));
  return lines.join('\n');
}

function exampleCredits({ exampleSources }: Guide) {
  return exampleSources.flatMap(({ copiedFrom, sources }, i) =>
    copiedFrom ? [`Example ${i + 1} from ${copiedFrom} ${sourceLink(sources[0])}`] : [],
  );
}

function sourceLink({ repo, commit, path, line }: Source) {
  return `https://github.com/${repo}/blob/${commit}/${path}#L${line}`;
}
