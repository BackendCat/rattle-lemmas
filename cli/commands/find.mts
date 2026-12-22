import { readIndex } from '../catalog/read-index.mts';
import { createPlanner, missingQuery, QueryMode, searchError } from '../query/plan.mts';
import { createSearch } from '../search/search.mts';
import { followUp } from '../show/shell.mts';
import { ExitCode, type Options, UsageError } from './options.mts';
import { lemmaText } from './text.mts';

export function find({ words, json, mode }: Options) {
  const query = words.join(' ');
  const problem = searchError(query);
  if (problem) throw new UsageError(problem, { printHelp: problem === missingQuery });

  const cards = readIndex();
  const reply = createSearch(cards)(createPlanner(cards)(query, mode));
  if (reply.results.length === 0) process.exitCode = ExitCode.NOTHING_FOUND;
  console.log(json ? JSON.stringify(reply) : replyText(reply));
}

type Reply = ReturnType<ReturnType<typeof createSearch>>;

const readings: Record<QueryMode, string> = {
  [QueryMode.GOAL]: 'a goal',
  [QueryMode.NAME]: 'a lemma name',
  [QueryMode.USES]: 'definitions',
};

function replyText({ results, readAs, message }: Reply) {
  const reading = `Read as ${readings[readAs]}.`;
  if (results.length === 0) return `${reading} ${message}`;

  const count = `${results.length} result${results.length === 1 ? '' : 's'}`;
  return [
    `${reading} ${count}.`,
    ...(message ? [message] : []),
    ...results.map(lemmaText),
    nextStep(results[0]),
  ].join('\n\n');
}

function nextStep({ id, related, instead, evidence, imports }: Reply['results'][number]) {
  const target = related ?? instead?.id ?? evidence?.id ?? id;
  const command = followUp('show', '--', target);
  if (!related && !instead && imports.length === 0) return `Sources: ${command}`;

  const label = related ? 'Related proof' : 'Project settings';
  return `${label}: ${command}\nCompare the premises with your goal, then run antt check src`;
}
