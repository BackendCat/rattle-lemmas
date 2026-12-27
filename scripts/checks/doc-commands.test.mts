import assert from 'node:assert/strict';
import test from 'node:test';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { createSearch, installedPlanner } from '../../cli/search/search.mts';
import { commands, requireFit } from './doc-commands.mts';

const cards = readIndex();
const plan = installedPlanner(cards);
const search = createSearch(cards);

test('a misspelled query in the guides is refused although it finds something', () => {
  for (const [query, misspelled] of [
    ['length reverse', 'length revers'],
    ['length-reverse', 'length-revers'],
    ['(xs : List A) -> length (reverse xs) = length xs', 'length (revers xs) = length xs'],
  ]) {
    requireFit(search(plan(query)), `find ${query}`);

    const reply = search(plan(misspelled));
    assert.ok(reply.results.length > 0, misspelled);
    assert.throws(() => requireFit(reply, `find ${misspelled}`), misspelled);
  }
});

test('a documented phrase must belong to the first result', () => {
  const reply = search(plan('parse one item exactly'));
  requireFit(reply, "find 'parse one item exactly'");
  assert.throws(() => requireFit(reply, "find 'parse two items exactly'"));
});

test('extract the Bash search with its multiline input, leaving the compiler walkthrough out', () => {
  const search = 'npx -y rattle-lemmas find "$(cat goal.txt)"';
  const guide = ['```bash', search, '```', '', '```bash', 'bazel test //...', '```'];
  assert.deepEqual(commands(guide.join('\n')), [search]);
});

test('a guide can quote a name, use a full id or send a structured query', () => {
  const reply = search(plan('length-reverse'));
  for (const request of [
    "find 'length-reverse'",
    'find native.List.length-reverse',
    JSON.stringify({ query: 'length-reverse' }),
  ]) {
    requireFit(reply, request);
  }
  assert.throws(() => requireFit(reply, 'find length-reverse-bad'));
});
