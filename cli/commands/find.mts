/**
 * `find`: search the index and print up to five results with the command to run next.
 * @module
 */

import { readIndex } from '../catalog/read-index.mts';
import { MISSING_QUERY, searchError } from '../query/plan.mts';
import { QueryMode } from '../query/query.mts';
import type { SearchReply } from '../search/reply.mts';
import type { SearchResult } from '../search/result.mts';
import { createSearch, installedPlanner } from '../search/search.mts';
import { followUp } from '../show/shell.mts';
import { Command, ExitCode, type Options, UsageError } from './options.mts';
import { resultText } from './text.mts';

const READINGS: Record<QueryMode, string> = {
  [QueryMode.GOAL]: 'a goal',
  [QueryMode.NAME]: 'a lemma name',
  [QueryMode.USES]: 'definitions',
};

export function find({ words, json, mode }: Options) {
  const text = words.join(' ');
  if (!text.trim()) throw new UsageError(MISSING_QUERY, true);

  const problem = searchError(text);
  if (problem) throw new UsageError(problem);

  const cards = readIndex();
  const plan = installedPlanner(cards);
  const search = createSearch(cards);

  const reply = search(plan(text, mode));
  if (reply.results.length === 0) {
    process.exitCode = ExitCode.NOTHING_FOUND;
    if (!json && text.includes('\u200b')) {
      console.error('The query contains a zero-width space (U+200B). Try removing it.');
    }
  }

  console.log(json ? JSON.stringify(reply) : replyText(reply));
}

function replyText({ results, readAs, equalMatchesNotShown, message }: SearchReply): string {
  const reading = `Read as ${READINGS[readAs]}.`;
  if (results.length === 0) return `${reading} ${message}`;

  const count = results.length === 1 ? '1 result' : `${results.length} results`;
  return [
    `${reading} ${count}.`,
    message,
    ...results.map(resultText),
    equalMatchesNotShown && leftOutText(equalMatchesNotShown, readAs),
    nextStep(results[0]),
  ]
    .filter(Boolean)
    .join('\n\n');
}

function leftOutText(count: number, readAs: QueryMode): string {
  const more = count === 1 ? '1 more lemma' : `${count} more lemmas`;
  return readAs === QueryMode.NAME
    ? `Not shown: ${more} with this name. Paste the goal to bring the right one to the top.`
    : `Not shown: ${more} matching as well as the last one above. ` +
        'Add types and premises to the goal to bring the right one to the top.';
}

function nextStep({ id, related, instead, evidence, imports }: SearchResult): string {
  if (related) return usage('Related proof', related);
  if (instead) return usage('Project settings', instead.id);

  const own = evidence?.id ?? id;
  if (imports.length > 0) return usage('Project settings', own);
  return `Sources: ${followUp(Command.SHOW, '--', own)}`;
}

function usage(label: string, id: string): string {
  const command = followUp(Command.SHOW, '--', id);
  return `${label}: ${command}\nCompare the premises with your goal, then run antt check src`;
}
