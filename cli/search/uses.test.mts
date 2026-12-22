import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { record } from '../../scripts/checks/results.mts';
import { readIndex } from '../catalog/read-index.mts';
import { readJson, root } from '../paths.mts';
import { createPlanner, searchError } from '../query/plan.mts';
import { createShow } from '../show/show.mts';
import { createSearch } from './search.mts';

// Build the inverse relation from show, independently of ranking and spelling.
const cards = readIndex();
const show = createShow(cards);
const search = createSearch(cards);
const plan = createPlanner(cards);
const aliases = readJson<Record<string, string>>(join(root, 'data/index/reexports.json'));
const origins = new Map<string, Set<string>>();
const excluded = new Set<string>();
const short = (name: string) => name.split('.').at(-1)!;
for (const { id } of cards) {
  const item = show(id)!;
  for (const name of item.uses) {
    const origin = Object.hasOwn(aliases, name) ? aliases[name] : name;
    if (!origins.has(origin)) origins.set(origin, new Set());
    origins.get(origin)!.add(item.id);
  }
}
const expected = new Map<string, Set<string>>();
for (const name of new Set([...origins.keys(), ...Object.keys(aliases)])) {
  const ids = origins.get(Object.hasOwn(aliases, name) ? aliases[name] : name);
  if (!ids) continue;
  if (!/\p{L}/u.test(short(name))) {
    excluded.add(name);
    continue;
  }
  for (const term of [name, short(name)]) {
    if (!expected.has(term)) expected.set(term, new Set());
    for (const id of ids) expected.get(term)!.add(id);
  }
}
const find = (term: string) => search(plan(term, 'uses'));

test('qualified and short definition searches return only statements using the term', () => {
  // Keep independent positive controls even if a future index drops a use.
  const controls = ['std.Option.get_or', 'std.Nat.zero'];
  const missed = controls.filter((term) => find(term).results.length === 0);
  assert.deepEqual(missed, []);
  let passed = 0;
  for (const [term, ids] of expected) {
    assert.equal(searchError(term), undefined, term);
    const { results } = find(term);
    assert.ok(results.length, `No results for ${term}`);
    for (const { id } of results) assert.ok(ids.has(id), `${id} does not use ${term}`);
    passed++;
  }
  console.log(
    'Excluded uses (no letter in the final component):',
    JSON.stringify([...excluded].sort()),
  );
  for (const term of excluded) {
    const reply = find(term);
    assert.equal(reply.results.length, 0, term);
    assert.match(reply.message!, /operator/, term);
  }
  record('lookups', {
    total: expected.size,
    passed,
    note: `${excluded.size} non-words listed separately`,
  });
});

test('absence advice names exactly the terms missing from shown results', () => {
  const unknown = 'MissingModule.never_used';
  const terms = [...expected.keys()];
  const cases = terms.flatMap((name, i) =>
    [unknown, terms[(i + 1) % terms.length], '0', '1', '[]', '+', '\u2261'].map((other) => [
      name,
      other,
    ]),
  );
  cases.push(['take', 'xs'], ['length', 'l'], ['reverse', 'A']);
  let passed = 0;
  for (const pair of cases) {
    const { results, message } = find(pair.join(' '));
    assert.ok(results.length, pair.join(' '));
    const visible = results
      .flatMap((hit) => [
        hit.statement,
        hit.instead?.statement,
        hit.evidence?.statement,
        ...hit.examples,
      ])
      .join('\n');
    const words = visible.split(/[\s(){}\u2983\u2984,[\]:]+/);
    const missing = pair.filter(
      (term) =>
        /\p{L}/u.test(short(term)) &&
        !results.some((hit) => expected.get(term)?.has(hit.id)) &&
        !words.includes(term) &&
        !visible.split(/[\s(){}\u2983\u2984,[\]:.]+/).includes(term),
    );
    assert.equal(
      message,

      missing.length > 0
        ? 'None of these statements contains ' +
            missing.map((term) => JSON.stringify(term)).join(' or ') +
            '.'
        : undefined,
      pair.join(' '),
    );
    passed++;
  }
  record('absence', {
    total: cases.length,
    passed,
    note: 'sample of pairs covering every searchable term',
  });
});

test('a statement using all requested definitions precedes every partial match', () => {
  const cases = new Set(['std.List.List std.List.Mem native.List.get_or']);
  for (const { id } of cards) {
    const names = show(id)!.uses.filter((name) => expected.has(name));
    if (names.length > 1) cases.add(names.slice(0, 3).join(' '));
  }
  for (const query of cases) {
    const terms = query.split(' ');
    const complete = (id: string) => terms.every((term) => expected.get(term)?.has(id));
    const { results } = find(query);
    assert.ok(results.length > 0 && complete(results[0].id), query);
    const partial = results.findIndex((hit) => !complete(hit.id));
    if (partial >= 0) {
      assert.ok(
        results.slice(partial).every((hit) => !complete(hit.id)),
        query,
      );
    }
  }
  record('complete', {
    total: cases.size,
    passed: cases.size,
    note: 'distinct pairs and triples from show',
  });
});
