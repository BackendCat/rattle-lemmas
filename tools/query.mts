import { join } from "node:path";
import { fingerprint, tokens, type Application, type Lemma } from "./card.ts";
import { readJson, root } from "./paths.mts";
import { retirementSnapshot } from "./evidence.mts";
import { retirementsPath } from "./review.mts";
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
  // Preserve the original tie order independently of display names.
  const key = (c: Lemma) => c.home === "tactic" ? "answer." + c.fingerprint : c.id;
  return key(a).localeCompare(key(b), "en", { numeric: true });
}

export function readIndex(area?: string): Lemma[] {
  const retired = new Set(retirementSnapshot.parse(readJson(retirementsPath)).map(r => r.fingerprint));
  const cards = readAllCards(area);
  if (!retired.size) return cards;
  // Keep independent declarations available when a harvested proof retires.
  return cards.filter(c => !((c.home === "tactic" || ("witness" in c && !c.registry)) && retired.has(c.fingerprint)))
    .map(c => "applications" in c && c.applications
      ? { ...c, applications: c.applications.filter(a => !retired.has(a.fingerprint)) } : c);
}

// Audits and discovery still need the complete checked evidence.
export function readAllCards(area?: string): Lemma[] {
  const directory = join(root, "index");
  const areas = readJson<string[]>(join(directory, "areas.json"));
  const readArea = (name: string) => readJson<Lemma[]>(join(directory, name + ".json"));
  if (area === undefined) return areas.flatMap(readArea).sort(scanOrder);
  if (!areas.includes(area)) throw new Error("Unknown lemma area: " + area);
  return readArea(area).sort(scanOrder);
}

// Operators participate in structural comparison and fingerprints only.
// Do not count e.g. std.Path.◌≡◌ as a shared definition in lexical search.
function lexical(name: string) {
  const short = shortName(name);
  return short !== "Type" && !short.startsWith("$") && /\p{L}/u.test(short);
}

// signature() qualifies imports and local definitions. Raw tokens, including
// dotted field accesses, can instead be variables from enclosing proofs.
function vocabulary(cards: (Lemma | Application)[]) {
  const known = new Set<string>();
  for (const card of cards) {
    if (!card.statement || card.home === "link-only") continue;
    const raw = new Set(tokens(card.statement));
    for (const name of card.names) {
      const dot = name.lastIndexOf(".");
      if (dot < 1 || raw.has(name) || !lexical(name)) continue;
      known.add(name);
      // A private abbreviation (e.g. a local x) cannot establish a global name.
      if (card.home === "upstream-hidden" && "module" in card && name.slice(0, dot) === card.module) continue;
      known.add(shortName(name));
    }
  }
  return known;
}

function prepare(known: ReadonlySet<string>, declaration: Lemma, application?: Application) {
  const card = application ?? declaration;
  const shape = card.statement ? describe(card.statement, known) : undefined;
  const names = new Set(card.names.filter(lexical).map(shortName));
  const operators = shape?.conclusion.split(" ").filter(w => /^[\p{Sm}&|]+$/u.test(w));
  const qualified = "module" in card ? card.module + "." + card.name : card.name;
  // An application cites its target. It does not declare the target's name.
  const route = "proof" in card ? undefined : card.publicRoute;
  const alias = route && route.module + "." + route.name;
  return { card, declaration, application, shape, operators, names, qualified, alias, route };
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
  const status = card.checked[card.upstream.slice(0, 7)] ?? (card.home === "upstream" ? "inferred" : "unchecked");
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

type Match = "exact" | "shape" | "names" | "weak";
type Hit = ReturnType<typeof withStatus> & { kind: Match; score: number };

function summary(card: Hit) {
  const { id, name, home, mount, statement, status, upstream, also_proved_by } = card;
  return {
    id, name, home, match: card.kind, score: card.score, import: card.import, mount, statement, status, upstream, also_proved_by,
    ...proofSteps(card), application: card.application && applicationSummary(card.application),
    source: statement === null ? card.sources[0] : undefined,
  };
}

function ranker(cards: Lemma[]) {
  // A reviewed family is evidence for a declaration, never an answer key.
  const declarations = cards.filter(card => !("match" in card || "registry" in card));
  const goals = (card: Lemma) => "applications" in card ? card.applications ?? [] : [];
  const known = vocabulary(declarations.flatMap(card => [card, ...goals(card)]));
  const entries = declarations.flatMap(card =>
    [prepare(known, card), ...goals(card).map(goal => prepare(known, card, goal))]);

  return function query(input: Query) {
    const term = input.name?.trim();
    const name = term && lexical(term) ? term : undefined;
    const statement = input.statement && normalizeQuery(input.statement);
    const shape = statement ? describe(statement, known) : undefined;
    const hash = input.fingerprint ?? (statement && fingerprint(statement, input.names?.map(spelling)));
    const names = input.names ? new Set(input.names.map(spelling).filter(lexical).map(shortName)) : shape?.names;
    const qualifiedNames = new Set(input.names?.filter(n => n.includes(".") && lexical(n)));
    const ranked = [];
    const weak = [];
    const operators = new Set(shape?.conclusion.split(" ").filter(w => /^[\p{Sm}&|]+$/u.test(w)));
    for (const entry of entries) {
      const { card, qualified, shape: candidate } = entry;
      const exactName = !!name && (name === card.name || name === qualified || name === card.id ||
        name === entry.alias || name === entry.route?.name);
      if (name && !exactName && !qualified.toLowerCase().includes(name.toLowerCase())) continue;
      const exact = hash === card.fingerprint;
      const found = shape && !input.names && candidate ? candidate.names : entry.names;
      const similarity = names ? overlap(names, found) : 0;
      const match = shape && candidate ? shapeRank(shape, candidate) : 0;
      if (!name && !exact && !similarity && !match) {
        if (!ranked.length && shape && candidate && operators.size && entry.operators?.some(w => operators.has(w))) {
          weak.push({ entry, rank: [overlap(shape.types, candidate.types), Number(!!card.import)],
            kind: "weak" as const, score: 0 });
        }
        continue;
      }
      const comparison = { entry, shape, qualifiedNames, name, exact, exactName, match, similarity };
      const rank = criteria.map(criterion => criterion.score(comparison));
      const kind: Match = exact || exactName ? "exact" : match ? "shape" : "names";
      // Evidence bands summarize the primary match. The complete vector
      // breaks ties within a band and remains the ordering authority.
      const lexicalScore = name ? name.length / qualified.length : similarity;
      const score = kind === "exact" ? 1 : match ? (6 + match) / 13 : lexicalScore * 0.4;
      ranked.push({ entry, rank, kind, score });
    }
    const pool = ranked.length ? ranked : weak;
    pool.sort((a, b) => compare(a.rank, b.rank));
    // Score every checked statement, then keep the best match per declaration.
    const hits = new Map<string, Hit>();
    for (const { entry: { declaration, application }, kind, score } of pool) {
      if (!hits.has(declaration.id)) hits.set(declaration.id, {
        ...withStatus(declaration, application), kind, score,
      });
      if (hits.size === 5) break;
    }
    return ranked.length ? { cards: [...hits.values()] } : {
      cards: [], closest: [...hits.values()], message: "No confident match. Try names from the goal or prove it locally.",
    };
  };
}

export function createQuery(cards: Lemma[]) {
  const search = ranker(cards);
  return (input: Query) => search(input).cards;
}

export function createSearch(cards: Lemma[]) {
  const search = ranker(cards);
  return (input: Query) => {
    const { cards, closest, message } = search(input);
    return { cards: cards.map(summary), ...(closest && { message, closest: closest.map(summary) }) };
  };
}
