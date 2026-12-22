import { lookupKeys } from '../query/plan.mts';
import { spelling } from '../query/spelling.mts';
import { type Entry, lexical } from './entries.mts';
import type { Shape } from './shape.mts';

// Definition queries refer to the statement returned by show. A checked
// example can specialize it with further names, which belong to goal search.
export function definitionLookup(entries: Entry[], aliases: Record<string, string>) {
  const byUse = new Map<string, Set<Entry>>();
  function add(name: string, entry: Entry) {
    for (const key of [name, name.split('.').at(-1)!]) {
      if (!byUse.has(key)) byUse.set(key, new Set());
      byUse.get(key)!.add(entry);
    }
  }
  const spellings = new Map<string, string[]>();
  for (const [alias, name] of Object.entries(aliases)) {
    if (!spellings.has(name)) spellings.set(name, []);
    spellings.get(name)!.push(alias);
  }
  for (const entry of entries) {
    if (entry.application) continue;
    for (const name of entry.definitions) {
      add(name, entry);
      for (const alias of spellings.get(name) ?? []) add(alias, entry);
    }
  }
  return (name: string) => {
    const translated = spelling(name);
    return (
      byUse.get(name) ?? (lexical(translated) || !lexical(name) ? byUse.get(translated) : undefined)
    );
  };
}

// A structural match preserves the number of non-parenthesis tokens,
// except for holes and the two directions of an equivalence. Include all
// lexical matches too, keeping scan order as the final tie breaker.
export function goalLookup(entries: Entry[]) {
  const buckets = new Map<string | number, number[]>();
  function add(key: string | number, index: number) {
    const list = buckets.get(key);
    if (list) {
      list.push(index);
    } else {
      buckets.set(key, [index]);
    }
  }
  const size = (words: string[]) => words.reduce((n, w) => n + Number(w !== '(' && w !== ')'), 0);
  entries.forEach(({ shape, names }, i) => {
    for (const name of shape?.names ?? names) add(name, i);
    if (!shape) return;
    add(size(shape.body), i);
    if (shape.premises) add(size(shape.terms), i);
    for (const direction of shape.equivalent) add(direction, i);
  });
  return (shape: Shape) => {
    if (shape.body.some((word) => /^(?:_|\?\d*)$/.test(word))) return entries;
    const indices = new Set<number>();
    for (const key of [size(shape.body), shape.symmetric, ...shape.names]) {
      for (const i of buckets.get(key) ?? []) indices.add(i);
    }
    return [...indices].sort((a, b) => a - b).map((i) => entries[i]);
  };
}

export function nameLookup(entries: Entry[]) {
  const byName = new Map<string, Entry[]>();
  for (const entry of entries) {
    for (const key of lookupKeys(entry.card)) {
      const sameName = byName.get(key);
      if (sameName) {
        sameName.push(entry);
      } else {
        byName.set(key, [entry]);
      }
    }
  }
  return byName;
}
