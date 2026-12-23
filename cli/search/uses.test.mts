import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { Check, record } from '../../scripts/shared/results.mts';
import { readIndex } from '../catalog/read-index.mts';
import { lastComponent } from '../catalog/syntax.mts';
import { ROOT, readJson } from '../paths.mts';
import { searchError } from '../query/plan.mts';
import { QueryMode } from '../query/query.mts';
import { createShow } from '../show/show.mts';
import { isHexLiteral } from './entries.mts';
import type { SearchResult } from './result.mts';
import { createSearch, installedPlanner } from './search.mts';

const cards = readIndex();
const show = createShow(cards);
const search = createSearch(cards);
const plan = installedPlanner(cards);
const reexports = readJson<Record<string, string>>(join(ROOT, 'data/index/reexports.json'));

/** What the search should find comes from `show`, independently of ranking and spelling. */
const usersByDefinition = groupByDefinition();
const definitions = [...new Set([...usersByDefinition.keys(), ...Object.keys(reexports)])];
const operators = definitions.filter(
  (name) => !isWord(name) && usersByDefinition.has(originOf(name)),
);
const usersByTerm = groupByTerm();

test('a definition finds only statements that use it, by its qualified and short name', () => {
  for (const [term, users] of usersByTerm) {
    const { results } = findUses(term);

    assert.equal(searchError(term), undefined, term);
    assert.ok(results.length > 0, `No results for ${term}`);
    for (const { id } of results) {
      assert.ok(users.has(id), `${id} does not use ${term}`);
    }
  }
  record(Check.LOOKUPS, {
    total: usersByTerm.size,
    passed: usersByTerm.size,
    note: `${operators.length} non-words listed separately`,
  });
});

// These do not depend on the uses in the index, which a broken build could lose.
test('well-known definitions have results', () => {
  assert.ok(findUses('std.Option.get_or').results.length > 0);
  assert.ok(findUses('std.Nat.zero').results.length > 0);
});

test('an operator finds nothing and gets advice', () => {
  for (const operator of operators) {
    const { results, message } = findUses(operator);

    assert.deepEqual(results, [], operator);
    assert.match(message!, /operator/, operator);
  }
});

test('the advice names exactly the words that are missing from the shown results', () => {
  const others = ['MissingModule.never_used', '0', '1', '[]', '+', '≡'];
  const terms = [...usersByTerm.keys()];
  const pairs = terms.flatMap((term, i) => {
    const neighbour = terms[(i + 1) % terms.length];
    return [neighbour, ...others].map((other) => [term, other]);
  });
  pairs.push(['take', 'xs'], ['length', 'l'], ['reverse', 'A']);

  for (const pair of pairs) {
    const query = pair.join(' ');
    const { results, message } = findUses(query);
    const missing = pair.filter(
      (term) => isWord(term) && !isHexLiteral(term) && !isShown(term, results),
    );
    const quoted = missing.map((term) => JSON.stringify(term)).join(' or ');
    const advice = quoted ? `None of these statements contains ${quoted}.` : undefined;

    assert.ok(results.length > 0, query);
    assert.equal(message, advice, query);
  }
  record(Check.ABSENCE, {
    total: pairs.length,
    passed: pairs.length,
    note: 'sample of pairs covering every searchable term',
  });
});

test('a statement using all requested definitions precedes every partial match', () => {
  const queries = new Set(['std.List.List std.List.Mem native.List.get_or']);
  for (const { id } of cards) {
    const terms = show(id)!.uses.filter((name) => usersByTerm.has(name));
    if (terms.length > 1) {
      queries.add(terms.slice(0, 3).join(' '));
    }
  }

  for (const query of queries) {
    const words = query.split(' ');
    const names = words.filter((word) => !isHexLiteral(word));
    const terms = names.length > 0 ? names : words;
    const usesAll = findUses(query).results.map(({ id }) =>
      terms.every((term) => usersByTerm.get(term)?.has(id)),
    );

    assert.equal(usesAll[0], true, query);
    assert.deepEqual(
      usesAll,
      usesAll.toSorted((left, right) => Number(right) - Number(left)),
      query,
    );
  }
  record(Check.COMPLETE, {
    total: queries.size,
    passed: queries.size,
    note: 'distinct pairs and triples from show',
  });
});

function findUses(text: string) {
  return search(plan(text, QueryMode.USES));
}

/** The ids of the lemmas that use each definition, under its original name. */
function groupByDefinition(): Map<string, Set<string>> {
  const users = new Map<string, Set<string>>();
  for (const card of cards) {
    const { id, uses } = show(card.id)!;
    for (const name of uses) {
      addAll(users, originOf(name), [id]);
    }
  }
  return users;
}

/** The same by everything that a user can type for the definition. */
function groupByTerm(): Map<string, Set<string>> {
  const users = new Map<string, Set<string>>();
  for (const name of definitions) {
    const ids = usersByDefinition.get(originOf(name));
    if (!ids || !isWord(name)) continue;
    addAll(users, name, ids);
    addAll(users, lastComponent(name), ids);
  }
  return users;
}

function addAll(groups: Map<string, Set<string>>, key: string, ids: Iterable<string>) {
  groups.set(key, new Set([...(groups.get(key) ?? []), ...ids]));
}

function originOf(name: string): string {
  return Object.hasOwn(reexports, name) ? reexports[name] : name;
}

function isWord(name: string): boolean {
  return /\p{L}/u.test(lastComponent(name));
}

/** Whether a result uses the term, or shows it as a word or as part of a dotted one. */
function isShown(term: string, results: readonly SearchResult[]): boolean {
  if (results.some(({ id }) => usersByTerm.get(term)?.has(id))) return true;

  const text = results
    .flatMap(({ statement, instead, evidence, examples }) => [
      statement,
      instead?.statement,
      evidence?.statement,
      ...examples,
    ])
    .join('\n');
  const words = text.split(/[\s(){}⦃⦄,[\]:]+/);
  const components = text.split(/[\s(){}⦃⦄,[\]:.]+/);
  return words.includes(term) || components.includes(term);
}
