import type { Application, Lemma, Registry } from "./card.ts";
import { fingerprintInput, tokens } from "./syntax.mts";
import { lookupKeys } from "./input.mts";
import { normalizeQuery, spelling } from "./spelling.mts";
import { describe, shortName } from "./shape.mts";

export interface Query {
  statement?: string | undefined;
  names?: string[] | undefined;
  name?: string | undefined;
  fingerprint?: string;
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
  return { card, declaration, application, shape, operators, names, qualified };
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
  shape: Shape | undefined;
  qualifiedNames: Set<string>;
  name: string | undefined;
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
    score: c => c.name && c.entry.declaration.name === c.name ? 2 : Number(c.exactName),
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

export function createSubstituteLookup(cards: Lemma[]) {
  const registry = new Map<string, Registry>();
  const copies = new Map<string, Registry>();
  for (const card of cards) {
    if (card.home !== "registry" || withStatus(card).status !== "accepted") continue;
    registry.set(card.id, card);
    if (card.copiedFrom) copies.set(card.copiedFrom, card);
  }
  return (card: Lemma) => {
    // A reviewed family link can use different definitions from its witness.
    if ("registry" in card && card.registry) return registry.get(card.registry);
    if (card.home !== "upstream-hidden") return;
    const copy = copies.get("match" in card ? card.match : card.id);
    if (copy?.fingerprint === card.fingerprint) return copy;
  };
}

function summary(card: Hit, copy?: Registry) {
  const { id, name, home, mount, statement, status, upstream, also_proved_by } = card;
  return {
    id, name, home, match: card.kind, score: card.score, import: card.import, mount, statement, status, upstream, also_proved_by,
    ...(copy && { substitute: { id: copy.id, import: copy.import, status: "accepted" as const } }),
    ...proofSteps(card), application: card.application && applicationSummary(card.application),
    source: statement === null ? card.sources[0] : undefined,
  };
}

// One insertion, deletion, replacement or adjacent transposition.
function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (b.length > a.length) return b.slice(i + 1) === a.slice(i);
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function noMatch(input: Query, byName: ReadonlyMap<string, unknown>, byId: ReadonlyMap<string, Lemma>) {
  const prefix = "No confident match. ";
  const term = input.name?.trim() ?? (input.names?.length === 1 ? input.names[0] : undefined);
  const text = input.statement ?? term;
  if (text && !/[\p{L}\p{N}]/u.test(text)) {
    return prefix + "Include the operands in a full goal or search for a definition. An operator alone is weak evidence.";
  }
  if (input.statement) {
    return prefix + "Try a goal with typed binders and spaces around operators, or search by definition names.";
  }
  if (!term) return prefix + "Try fewer definition names or paste the AnTT goal instead of a sentence.";
  const fold = (value: string) => value.toLowerCase().replaceAll("-", "_");
  const wanted = fold(term);
  let suggestion;
  for (const key of [...byName.keys(), ...byId.keys()]) {
    const candidate = fold(key);
    if (candidate === wanted) return prefix + "Try the lemma name or id " + key + ".";
    if (!suggestion && wanted.length >= 4 && near(wanted, candidate)) suggestion = key;
  }
  if (suggestion) return prefix + "Did you mean " + suggestion + "? Try that name or id.";
  return prefix + "Check the spelling, try a shorter lemma name with --name (MCP name), or paste the AnTT goal.";
}

type Sha256 = (input: string) => string;

function ranker(cards: Lemma[], sha256: Sha256) {
  // A reviewed family is evidence for a declaration, never an answer key.
  const declarations = cards.filter(card => !("match" in card || "registry" in card));
  const goals = (card: Lemma) => "applications" in card ? card.applications ?? [] : [];
  const known = vocabulary(declarations.flatMap(card => [card, ...goals(card)]));
  const entries = declarations.flatMap(card =>
    [prepare(known, card), ...goals(card).map(goal => prepare(known, card, goal))]);

  const byId = new Map(cards.map(card => [card.id, card]));
  const byName = new Map<string, typeof entries>();
  for (const entry of entries) {
    for (const key of lookupKeys(entry.card)) {
      const matches = byName.get(key);
      if (matches) matches.push(entry);
      else byName.set(key, [entry]);
    }
  }

  return function query(input: Query) {
    const term = input.name?.trim();
    // Evidence records can be addressed directly without entering goal rankings.
    const record = term && byId.get(term);
    if (record) return { cards: [{ ...withStatus(record), kind: "exact" as const, score: 1 }] };
    const matches = term ? byName.get(term) : undefined;
    const name = term && (matches || lexical(term)) ? term : undefined;
    const statement = input.statement && normalizeQuery(input.statement);
    const shape = statement ? describe(statement, known) : undefined;
    const hash = input.fingerprint ?? (statement && sha256(fingerprintInput(statement, input.names?.map(spelling))));
    const names = input.names ? new Set(input.names.map(spelling).filter(lexical).map(shortName)) : shape?.names;
    const qualifiedNames = new Set(input.names?.filter(n => n.includes(".") && lexical(n)));
    const ranked = [];
    const weak = [];
    const operators = new Set(shape?.conclusion.split(" ").filter(w => /^[\p{Sm}&|]+$/u.test(w)));
    for (const entry of matches ?? entries) {
      const { card, qualified, shape: candidate } = entry;
      const exactName = !!matches;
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
      cards: [], closest: [...hits.values()], message: noMatch(input, byName, byId),
    };
  };
}

export function createQuery(cards: Lemma[], sha256: Sha256) {
  const search = ranker(cards, sha256);
  return (input: Query) => search(input).cards;
}

export function createSearch(cards: Lemma[], sha256: Sha256) {
  const search = ranker(cards, sha256);
  const substitute = createSubstituteLookup(cards);
  const summarize = (card: Hit) => summary(card, substitute(card));
  return (input: Query) => {
    const { cards, closest, message } = search(input);
    return { cards: cards.map(summarize), ...(closest && { message, closest: closest.map(summarize) }) };
  };
}
