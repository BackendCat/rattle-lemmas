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
  const route = card.import?.split(" ");
  const alias = route && route[1] + "." + route.at(-1);
  return { card, shape, names, qualified, alias };
}

function overlap(wanted: Set<string>, found: Set<string>): number {
  let common = 0;
  for (const name of wanted) if (found.has(name)) common++;
  return common ? common / (wanted.size + found.size - common) : 0;
}

type Shape = ReturnType<typeof describe>;

function shapeRank(wanted: Shape, candidate: Shape): number {
  if (wanted.exact === candidate.exact) return 6;
  if (wanted.pattern === candidate.pattern) return 5;
  if (wanted.symmetric === candidate.symmetric) return 4;
  if (wanted.reordered === candidate.reordered) return 3;
  if (candidate.equivalent.includes(wanted.symmetric)) return 2;
  if (wanted.flat === candidate.flat) return 1;
  return 0;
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
    const qualifiedNames = new Set(input.names?.filter(n => n.includes(".")));
    const ranked = [];
    for (const entry of entries) {
      const { card, qualified, shape: candidate } = entry;
      const exactName = !!name && (name === card.name || name === qualified || name === card.id ||
        name === entry.alias || name === entry.alias?.split(".").at(-1));
      if (name && !exactName && !qualified.toLowerCase().includes(name.toLowerCase())) continue;
      const exact = hash === card.fingerprint;
      const found = shape && !input.names && candidate ? candidate.names : entry.names;
      const similarity = names ? overlap(names, found) : 0;
      const match = shape && candidate ? shapeRank(shape, candidate) : 0;
      if (!name && !exact && !similarity && !match) continue;
      const rank = [
        Number(exact), Number(exactName), match,
        qualifiedNames.size ? overlap(qualifiedNames, new Set(card.names)) : 0,
        similarity,
        shape && shape.conclusion === candidate?.conclusion ? 1 : 0,
        // Prefer a usable route when different proofs state the same fact.
        card.import ? 1 : 0,
        shape && candidate ? overlap(shape.types, candidate.types) : 0,
        qualified.startsWith("native.") ? 3 : qualified.startsWith("std.") ? 2 :
          qualified.startsWith("Rattle.core.") ? 1 : 0,
        name ? -qualified.length : 0,
      ];
      ranked.push({ card, rank });
    }
    ranked.sort((a, b) => compare(a.rank, b.rank));
    return ranked.slice(0, 5).map(({ card }) => result(card));
  };
}
