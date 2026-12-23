/**
 * The ways to reach entries without scoring the whole index: by name, by definition and by
 * the shape of a goal.
 * @module
 */

import { lastComponent } from '../catalog/syntax.mts';
import { lookupKeys } from '../query/plan.mts';
import { spelling } from '../query/spelling.mts';
import { type Entry, isDefinitionName } from './entries.mts';
import { isHole } from './match.mts';
import type { Shape } from './shape.mts';

/** Entries by every name they answer to, short and qualified. */
export function createNameLookup(entries: readonly Entry[]): Map<string, Entry[]> {
  const byName = new Map<string, Entry[]>();
  for (const entry of entries) {
    for (const key of lookupKeys(entry.card)) {
      pushTo(byName, key, entry);
    }
  }

  return byName;
}

/** Finds the entries that use a definition, given by its qualified or short name. */
export type DefinitionLookup = (name: string) => ReadonlySet<Entry> | undefined;

/**
 * Definition queries refer to the statement that `show` returns. An example can specialize it
 * with further names, which belong to goal search.
 */
export function createDefinitionLookup(
  entries: readonly Entry[],
  reexports: Readonly<Record<string, string>>,
): DefinitionLookup {
  const otherNamesOf = new Map<string, string[]>();
  for (const [name, original] of Object.entries(reexports)) {
    pushTo(otherNamesOf, original, name);
  }

  const users = new Map<string, Set<Entry>>();
  for (const entry of entries) {
    if (entry.application) continue;
    for (const definition of entry.definitions) {
      for (const name of [definition, ...(otherNamesOf.get(definition) ?? [])]) {
        addUser(users, name, entry);
        addUser(users, lastComponent(name), entry);
      }
    }
  }

  return (name) => {
    const translated = spelling(name);
    // A word such as `iff` must not turn into a search for the operator.
    const becomesOperator = isDefinitionName(name) && !isDefinitionName(translated);
    return users.get(name) ?? (becomesOperator ? undefined : users.get(translated));
  };
}

function addUser(users: Map<string, Set<Entry>>, name: string, entry: Entry) {
  const known = users.get(name) ?? new Set();
  users.set(name, known.add(entry));
}

/** Finds the modules that export a name, given with its module or without, and no lemma for it. */
export type ExportLookup = (name: string) => readonly string[];

export function createExportLookup(
  unlisted: Readonly<Record<string, readonly string[]>>,
): ExportLookup {
  const modules = new Map<string, string[]>();
  for (const [module, names] of Object.entries(unlisted)) {
    for (const name of names) {
      pushTo(modules, name, module);
    }
  }

  return (name) => {
    const short = lastComponent(name);
    const exporting = modules.get(short) ?? [];
    return name === short ? exporting : exporting.filter((module) => name === `${module}.${short}`);
  };
}

/** Finds the entries worth comparing with a goal. */
export type GoalLookup = (goal: Shape) => readonly Entry[];

/**
 * A structural match keeps the number of words without parentheses, except for holes and for
 * the two directions of an equivalence. Entries that share a definition are included too.
 */
export function createGoalLookup(entries: readonly Entry[]): GoalLookup {
  const positions = new Map<string | number, number[]>();
  for (const [position, { shape, names }] of entries.entries()) {
    for (const key of shape ? goalKeys(shape) : names) {
      pushTo(positions, key, position);
    }
  }

  return (goal) => {
    if (goal.words.some(isHole)) return entries;

    const keys = [wordCount(goal.words), goal.mirrored, ...goal.names];
    const candidates = new Set(keys.flatMap((key) => positions.get(key) ?? []));
    // Ranking breaks its last ties in index order.
    return [...candidates].sort((left, right) => left - right).map((position) => entries[position]);
  };
}

function goalKeys(shape: Shape): (string | number)[] {
  const keys = [...shape.names, ...shape.directions, wordCount(shape.words)];
  return shape.hasPremises ? [...keys, wordCount(shape.conclusionWords)] : keys;
}

function wordCount(words: readonly string[]): number {
  return words.filter((word) => word !== '(' && word !== ')').length;
}

function pushTo<Key, Value>(lists: Map<Key, Value[]>, key: Key, value: Value) {
  const list = lists.get(key);
  if (list) {
    list.push(value);
  } else {
    lists.set(key, [value]);
  }
}
