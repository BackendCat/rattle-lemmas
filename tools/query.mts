import { join } from "node:path";
import { fingerprint, type Lemma } from "./card.ts";
import { readJson, root } from "./paths.mts";
import { describe, shortName } from "./shape.mts";

export interface Query {
  statement?: string;
  names?: string[];
  name?: string;
  fingerprint?: string;
}

export function readIndex(): Lemma[] {
  return readJson(join(root, "index/lemmas.json"));
}

function prepare(card: Lemma) {
  const shape = card.statement ? describe(card.statement) : undefined;
  const names = new Set(card.names.map(shortName));
  const qualified = "module" in card ? card.module + "." + card.name : card.name;
  return { card, shape, names, qualified };
}

function overlap(wanted: Set<string>, found: Set<string>): number {
  let common = 0;
  for (const name of wanted) if (found.has(name)) common++;
  return common ? common / (wanted.size + found.size - common) : 0;
}

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return b[i] - a[i];
  }
  return 0;
}

function result(card: Lemma) {
  const status = card.checked[card.upstream.slice(0, 7)] ?? "unchecked";
  return { ...card, status };
}

export function createQuery(cards: Lemma[]) {
  // A reviewed family is evidence for a declaration, never an answer key.
  const entries = cards.filter(card => !("match" in card)).map(prepare);

  return function query(input: Query) {
    const name = input.name?.trim();
    const statement = input.statement?.trim();
    const shape = statement ? describe(statement) : undefined;
    const hash = input.fingerprint ?? (statement && fingerprint(statement, input.names));
    const names = input.names ? new Set(input.names.map(shortName)) : shape?.names;
    const ranked = [];
    for (const entry of entries) {
      const { card, qualified, shape: candidate } = entry;
      const exactName = name === card.name || name === qualified || name === card.id;
      if (name && !exactName && !qualified.toLowerCase().includes(name.toLowerCase())) continue;
      const exact = hash === card.fingerprint;
      const found = shape && !input.names && candidate ? candidate.names : entry.names;
      const similarity = names ? overlap(names, found) : 0;
      const same = shape && candidate && shape.pattern === candidate.pattern;
      const symmetric = shape && candidate && shape.symmetric === candidate.symmetric;
      const direction = shape && candidate && candidate.equivalent.includes(shape.symmetric);
      if (!name && !exact && !similarity && !same && !symmetric && !direction) continue;
      const rank = [
        Number(exact), Number(exactName),
        shape && shape.exact === candidate?.exact ? 1 : 0,
        same ? 3 : symmetric ? 2 : direction ? 1 : 0,
        similarity,
        shape && shape.conclusion === candidate?.conclusion ? 1 : 0,
        card.import ? 1 : 0,
        qualified.startsWith("native.") ? 1 : 0,
        name ? -qualified.length : 0,
      ];
      ranked.push({ card, rank });
    }
    ranked.sort((a, b) => compare(a.rank, b.rank));
    return ranked.slice(0, 5).map(({ card }) => result(card));
  };
}
