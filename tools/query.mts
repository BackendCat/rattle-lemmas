import { join } from "node:path";
import { fingerprint, type Application, type Lemma } from "./card.ts";
import { readJson, root } from "./paths.mts";
import { normalizeQuery, spelling } from "./spelling.mts";
import { describe, shortName } from "./shape.mts";

export interface Query {
  statement?: string;
  names?: string[];
  name?: string;
  fingerprint?: string;
}

// Stable ranking breaks ties in the original scan order, even across areas.
function scanOrder(a: Lemma, b: Lemma): number {
  if ("path" in a && "path" in b) {
    if (a.path === b.path) return a.line - b.line;
    return a.path < b.path ? -1 : 1;
  }
  if ("path" in a) return -1;
  if ("path" in b) return 1;
  return a.id.localeCompare(b.id, "en", { numeric: true });
}

export function readIndex(area?: string): Lemma[] {
  const directory = join(root, "index");
  const areas = readJson<string[]>(join(directory, "areas.json"));
  const readArea = (name: string) => readJson<Lemma[]>(join(directory, name + ".json"));
  if (area === undefined) return areas.flatMap(readArea).sort(scanOrder);
  if (!areas.includes(area)) throw new Error("Unknown lemma area: " + area);
  return readArea(area).sort(scanOrder);
}

function prepare(declaration: Lemma, application?: Application) {
  const card = application ?? declaration;
  const shape = card.statement ? describe(card.statement) : undefined;
  const names = new Set(card.names.map(shortName));
  const qualified = "module" in card ? card.module + "." + card.name : card.name;
  // An application cites its target. It does not declare the target's name.
  const route = "proof" in card ? undefined : card.publicRoute;
  const alias = route && route.module + "." + route.name;
  return { card, declaration, application, shape, names, qualified, alias, route };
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

interface Comparison {
  entry: ReturnType<typeof prepare>;
  shape?: Shape;
  qualifiedNames: Set<string>;
  name?: string;
  exact: boolean;
  exactName: boolean;
  match: number;
  similarity: number;
}

interface Criterion {
  name: string;
  why: string;
  score: (comparison: Comparison) => number;
}

const criteria: Criterion[] = [
  {
    name: "fingerprint",
    why: "The same normalized statement over the same definitions is the strongest evidence.",
    score: c => Number(c.exact),
  },
  {
    name: "exact name",
    why: "An explicit name, alias or id should beat a substring.",
    score: c => Number(c.exactName),
  },
  {
    name: "statement shape",
    why: "Similar conclusions and premises say more than shared vocabulary.",
    score: c => c.match,
  },
  {
    name: "qualified names",
    why: "Explicit modules distinguish definitions with the same short name.",
    score: ({ qualifiedNames, entry }) =>
      qualifiedNames.size ? overlap(qualifiedNames, new Set(entry.card.names)) : 0,
  },
  {
    name: "short names",
    why: "Shared names matter even when the caller omits module paths.",
    score: c => c.similarity,
  },
  {
    name: "conclusion",
    why: "The requested fact may occur only as a premise in another lemma.",
    score: ({ shape, entry }) => shape && shape.conclusion === entry.shape?.conclusion ? 1 : 0,
  },
  {
    name: "usable proof",
    why: "Prefer a usable route when different proofs state the same fact.",
    score: c => Number(!!c.entry.card.import || c.entry.card.home === "tactic"),
  },
  {
    name: "binder types",
    why: "Matching parameter types make an otherwise similar lemma easier to apply.",
    score: ({ shape, entry }) => shape && entry.shape ? overlap(shape.types, entry.shape.types) : 0,
  },
  {
    name: "namespace",
    why: "Break ties in favor of common Rattle dependencies, starting with native.",
    score: ({ entry: { qualified } }) => qualified.startsWith("native.") ? 3 :
      qualified.startsWith("std.") ? 2 : qualified.startsWith("Rattle.core.") ? 1 : 0,
  },
  {
    name: "name length",
    why: "A shorter qualified name is a closer completion of a partial name.",
    score: ({ name, entry }) => name ? -entry.qualified.length : 0,
  },
];

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return b[i] - a[i];
  }
  return 0;
}

export function withStatus(card: Lemma, application?: Application) {
  const status = card.checked[card.upstream.slice(0, 7)] ?? "unchecked";
  return { ...card, status, ...(application && { application }) };
}

export function proofSteps(card: Lemma | Application) {
  if (!("proof" in card)) return {};
  const { imports, parameters, unfold, proof, target } = card;
  return { imports, parameters, unfold, proof, target };
}

export function applicationSummary(card: Application) {
  const { name, statement, fingerprint, mount, checked, upstream } = card;
  return { name, statement, fingerprint, mount, status: checked[upstream.slice(0, 7)], ...proofSteps(card) };
}

export function summary(card: ReturnType<typeof withStatus>) {
  const { id, name, home, mount, statement, status, upstream, also_proved_by } = card;
  return {
    id, name, home, import: card.import, mount, statement, status, upstream, also_proved_by,
    ...proofSteps(card), application: card.application && applicationSummary(card.application),
    source: statement === null ? card.sources[0] : undefined,
  };
}

export function createQuery(cards: Lemma[]) {
  // A reviewed family is evidence for a declaration, never an answer key.
  const entries = cards.flatMap(card => {
    if ("match" in card || "registry" in card) return [];
    const goals = "applications" in card ? card.applications ?? [] : [];
    return [prepare(card), ...goals.map(goal => prepare(card, goal))];
  });

  return function query(input: Query) {
    const name = input.name?.trim();
    const statement = input.statement && normalizeQuery(input.statement);
    const shape = statement ? describe(statement) : undefined;
    const hash = input.fingerprint ?? (statement && fingerprint(statement, input.names?.map(spelling)));
    const names = input.names ? new Set(input.names.map(spelling).map(shortName)) : shape?.names;
    const qualifiedNames = new Set(input.names?.filter(n => n.includes(".")));
    const ranked = [];
    for (const entry of entries) {
      const { card, qualified, shape: candidate } = entry;
      const exactName = !!name && (name === card.name || name === qualified || name === card.id ||
        name === entry.alias || name === entry.route?.name);
      if (name && !exactName && !qualified.toLowerCase().includes(name.toLowerCase())) continue;
      const exact = hash === card.fingerprint;
      const found = shape && !input.names && candidate ? candidate.names : entry.names;
      const similarity = names ? overlap(names, found) : 0;
      const match = shape && candidate ? shapeRank(shape, candidate) : 0;
      if (!name && !exact && !similarity && !match) continue;
      const comparison = { entry, shape, qualifiedNames, name, exact, exactName, match, similarity };
      const rank = criteria.map(criterion => criterion.score(comparison));
      ranked.push({ entry, rank });
    }
    ranked.sort((a, b) => compare(a.rank, b.rank));
    // Score every checked statement, then keep the best match per declaration.
    const hits = new Map<string, ReturnType<typeof withStatus>>();
    for (const { entry: { declaration, application } } of ranked) {
      if (!hits.has(declaration.id)) hits.set(declaration.id, withStatus(declaration, application));
      if (hits.size === 5) break;
    }
    return [...hits.values()];
  };
}
