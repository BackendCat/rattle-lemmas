import {
  type Application,
  type Family,
  Kind,
  type Lemma,
  type Registry,
} from '../catalog/card.mts';
import { renamed } from '../catalog/renames.mts';
import { lookupKeys, QueryMode } from '../query/plan.mts';
import { normalizeQuery, spelling } from '../query/spelling.mts';
import { fingerprintInput, tokens } from '../query/syntax.mts';
import { type Release, result, usesOf } from '../show/output.mts';
import { followUp } from '../show/shell.mts';
import { Match, matcher } from './match.mts';
import { describe, shortName } from './shape.mts';

export interface Query {
  invalid?: boolean;
  parameters?: string[];
  statement?: string | undefined;
  names?: string[] | undefined;
  name?: string | undefined;
  fingerprint?: string;
}

// Operators participate in structural comparison and fingerprints only.
// Do not count e.g. std.Path.◌≡◌ as a shared definition in lexical search.
function lexical(name: string) {
  const short = name.split('.').at(-1)!;
  return short !== 'Type' && !short.startsWith('$') && /\p{L}/u.test(short);
}

// signature() qualifies imports and local definitions. Raw tokens, including
// dotted field accesses, can instead be variables from enclosing proofs.
function vocabulary(cards: (Lemma | Application)[]) {
  const known = new Set<string>();
  for (const card of cards) {
    if (!card.statement || card.kind === Kind.LINK_ONLY) continue;
    const raw = new Set(tokens(card.statement));
    for (const name of usesOf(card)) {
      const dot = name.lastIndexOf('.');
      if (dot < 1 || (!card.uses && raw.has(name)) || !lexical(name)) continue;
      known.add(name);
      // A private abbreviation (e.g. a local x) cannot establish a global name.
      if (
        card.kind === Kind.RATTLE_PRIVATE &&
        'module' in card &&
        name.slice(0, dot) === card.module
      ) {
        continue;
      }
      known.add(shortName(name));
    }
  }
  return known;
}

function prepare(
  known: ReadonlySet<string>,
  origin: (name: string) => string,
  declaration: Lemma,
  application?: Application,
) {
  const card = application ?? declaration;
  const shape = card.statement ? describe(card.statement, known) : undefined;
  const names = new Set(usesOf(card).filter(lexical).map(shortName));
  const qualified = 'module' in card ? `${card.module}.${card.name}` : card.name;
  const definitions = new Set(usesOf(card).map(origin));
  return { card, declaration, application, shape, names, qualified, definitions };
}

function overlap(wanted: Set<string>, found: Set<string>): number {
  let common = 0;
  for (const name of wanted) {
    if (found.has(name)) common++;
  }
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
  complete: boolean;
  similarity: number;
}

interface Criterion {
  name: string;
  why: string;
  score: (comparison: Comparison) => number;
}

const criteria: Criterion[] = [
  {
    name: 'fingerprint',
    why: 'The same normalized statement over the same definitions is the strongest evidence.',
    score: (c) => Number(c.exact),
  },
  {
    name: 'exact name',
    why: 'An explicit name, alias or id should beat a substring.',
    score: (c) => (c.name && c.entry.declaration.name === c.name ? 2 : Number(c.exactName)),
  },
  {
    name: 'statement shape',
    why: 'Similar conclusions and premises say more than shared vocabulary.',
    score: (c) => c.match,
  },
  {
    name: 'all definitions',
    why: 'A complete match takes priority over the size of the statement vocabulary.',
    score: (c) => Number(c.complete),
  },
  {
    name: 'qualified names',
    why: 'Explicit modules distinguish definitions with the same short name.',
    score: ({ qualifiedNames, entry }) =>
      qualifiedNames.size > 0 ? overlap(qualifiedNames, entry.definitions) : 0,
  },
  {
    name: 'short names',
    why: 'Shared names matter even when the caller omits module paths.',
    score: (c) => c.similarity,
  },
  {
    name: 'conclusion',
    why: 'The requested fact may occur only as a premise in another lemma.',
    score: ({ shape, entry }) => (shape && shape.conclusion === entry.shape?.conclusion ? 1 : 0),
  },
  {
    name: 'usable proof',
    why: 'Prefer a usable route when different proofs state the same fact.',
    score: (c) => Number(Boolean(c.entry.card.imports)),
  },
  {
    name: 'binder types',
    why: 'Matching parameter types make an otherwise similar lemma easier to apply.',
    score: ({ shape, entry }) =>
      shape && entry.shape ? overlap(shape.types, entry.shape.types) : 0,
  },
  {
    name: 'namespace',
    why: 'Break ties in favor of common Rattle dependencies, starting with native.',
    score: ({ entry: { qualified } }) =>
      qualified.startsWith('native.')
        ? 3
        : qualified.startsWith('std.')
          ? 2
          : qualified.startsWith('Rattle.core.')
            ? 1
            : 0,
  },
  {
    name: 'name length',
    why: 'A shorter qualified name is a closer completion of a partial name.',
    score: ({ name, entry }) => (name ? -entry.qualified.length : 0),
  },
];

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return b[i] - a[i];
  }
  return 0;
}

export type Hit = Lemma & { application?: Application; match: Match };

export function createSubstituteLookup(cards: Lemma[]) {
  const registry = new Map<string, Registry>();
  const copies = new Map<string, { target: Lemma; fingerprint: string }>();
  for (const card of cards) {
    if (!card.checked || !card.imports) continue;
    if (card.kind === Kind.RATTLE_LEMMAS) registry.set(card.id, card);
    const examples = 'applications' in card ? (card.applications ?? []) : [];
    for (const goal of [card, ...examples]) {
      if ('copiedFrom' in goal && goal.copiedFrom && goal.checked) {
        copies.set(goal.copiedFrom, { target: card, fingerprint: goal.fingerprint });
      }
    }
  }
  return (card: Lemma) => {
    // A reviewed family link can use different definitions from its witness.
    if ('library' in card && card.library) return registry.get(card.library);
    if (card.kind !== Kind.RATTLE_PRIVATE) return;
    const copy = copies.get('declaration' in card ? card.declaration : card.id);
    if (copy?.fingerprint === card.fingerprint) return copy.target;
  };
}

export interface Resolution {
  card: Lemma;
  evidence?: Family;
  copy?: Lemma;
  related?: string;
}

export function createResolver(cards: Lemma[]) {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const substitute = createSubstituteLookup(cards);
  return (row: Lemma): Resolution => {
    if ('witness' in row) {
      const target = row.library ?? ('declaration' in row && row.declaration);
      if (target) {
        const card = byId.get(target);
        if (!card) throw new Error(`Missing declaration ${target}`);
        const copy = card.kind === Kind.RATTLE_PRIVATE ? substitute(row) : undefined;
        const related = !copy ? substitute(card)?.id : undefined;
        return { card, evidence: row, copy, related };
      }
    }
    return { card: row, copy: substitute(row) };
  };
}

// One insertion, deletion, replacement or adjacent transposition.
function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (b.length > a.length) return b.slice(i + 1) === a.slice(i);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}

function noMatch(
  input: Query,
  byName: ReadonlyMap<string, unknown>,
  byId: ReadonlyMap<string, Lemma>,
) {
  const term = input.name ?? (input.names?.length === 1 ? input.names[0] : undefined);
  const text = input.statement ?? term;
  if ((term && input.names && !lexical(term)) || (text && !/[\p{L}\p{N}]/u.test(text))) {
    return 'Include the operands of the operator in a goal or search for a definition.';
  }
  if (input.statement) {
    return (
      'Nothing in the index matches this goal. Try fewer premises or search by definition. Report a missing lemma: ' +
      'https://github.com/BackendCat/rattle-lemmas/issues/new/choose'
    );
  }
  if (!term) return 'Try fewer definition names or paste the AnTT goal.';
  if (input.names && (byName.has(term) || byId.has(renamed(term)?.new ?? term))) {
    return `No match as a definition. Try ${followUp('find', '--as', QueryMode.NAME, '--', term)}`;
  }
  const fold = (value: string) => value.toLowerCase().replaceAll('-', '_');
  const wanted = fold(term);
  const suggestions = new Set<string>();
  for (const key of [...byName.keys(), ...byId.keys()]) {
    if (wanted.length >= 4 && near(wanted, fold(key))) suggestions.add(key);
    if (suggestions.size === 3) break;
  }
  for (const key of [...suggestions]) {
    const reversed = key.split('-').reverse().join('-');
    if (byName.has(reversed)) suggestions.add(reversed);
  }
  const hint =
    suggestions.size > 0
      ? `Closest names: ${[...suggestions].join(', ')}.`
      : 'Check the spelling or paste the AnTT goal.';
  if (input.names) return `No statement uses "${term}". ${hint}`;
  return `No lemma is called "${term}". ${hint}`;
}

// Definition queries refer to the statement returned by show. A checked
// example can specialize it with further names, which belong to goal search.
type Entry = ReturnType<typeof prepare>;

function definitionLookup(entries: Entry[], aliases: Record<string, string>) {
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
function goalLookup(entries: Entry[]) {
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

type Sha256 = (input: string) => string;

function ranker(cards: Lemma[], sha256: Sha256, aliases: Record<string, string>) {
  const origin = (name: string) => (Object.hasOwn(aliases, name) ? aliases[name] : name);
  // A reviewed family is evidence for a declaration, never an answer key.
  const declarations = cards.filter((card) => !('declaration' in card || 'library' in card));
  const goals = (card: Lemma) => ('applications' in card ? (card.applications ?? []) : []);
  const known = vocabulary(declarations.flatMap((card) => [card, ...goals(card)]));
  for (const alias of Object.keys(aliases)) {
    if (known.has(origin(alias))) known.add(alias);
  }
  const entries = declarations.flatMap((card) => [
    prepare(known, origin, card),
    ...goals(card).map((goal) => prepare(known, origin, card, goal)),
  ]);

  const byId = new Map(cards.map((card) => [card.id, card]));
  const byName = new Map<string, typeof entries>();
  const candidates = goalLookup(entries);
  const lookup = definitionLookup(entries, aliases);
  for (const entry of entries) {
    for (const key of lookupKeys(entry.card)) {
      const matches = byName.get(key);
      if (matches) {
        matches.push(entry);
      } else {
        byName.set(key, [entry]);
      }
    }
  }

  return function query(input: Query): { cards: Hit[]; message?: string; absent?: string[] } {
    if (input.invalid) return { cards: [], message: 'Paste only the AnTT goal.' };
    const term = input.name?.trim();
    // Evidence records can be addressed directly without entering goal rankings.
    const record = term && byId.get(renamed(term)?.new ?? term);
    if (record) return { cards: [{ ...record, match: Match.EXACT }] };
    const matches = term ? byName.get(term) : undefined;
    const name = term && (matches || lexical(term)) ? term : undefined;
    const statement = input.statement && normalizeQuery(input.statement);
    const shape = statement ? describe(statement, known, true) : undefined;
    const fits = shape && matcher(shape.body);
    const hash =
      input.fingerprint ??
      (statement && sha256(fingerprintInput(statement, input.names?.map(spelling))));
    const names = input.names
      ? new Set(input.names.map(spelling).filter(lexical).map(shortName))
      : shape?.names;
    const qualifiedNames = new Set(
      input.names?.filter((n) => n.includes('.') && lexical(n)).map(origin),
    );
    const terms = input.names ?? shape?.references;
    const definitions = new Set(terms?.filter((n) => n.includes('.') && lexical(n)).map(origin));
    const unqualified = new Set(
      terms
        ?.filter((n) => !n.includes('.'))
        .map(spelling)
        .map(shortName),
    );
    const requested =
      input.names && !statement && !input.fingerprint && !term
        ? new Map(input.names.map((n) => [n, lookup(n)]))
        : undefined;
    // Operators can occur in the shown hits even though they cannot
    // select candidates on their own.
    const shared = new Map<Entry, number>();
    for (const [word, uses] of requested ?? []) {
      if (!uses || !lexical(word)) continue;
      for (const entry of uses) shared.set(entry, (shared.get(entry) ?? 0) + 1);
    }
    const ranked = [];
    const pool =
      shape && !input.names && !input.fingerprint && definitions.size === 0
        ? candidates(shape)
        : entries;
    for (const entry of requested ? shared.keys() : (matches ?? pool)) {
      const { card, qualified, shape: candidate } = entry;
      const exactName = Boolean(matches);
      if (name && !exactName && !qualified.toLowerCase().includes(name.toLowerCase())) continue;
      const exact = hash === card.fingerprint;
      const found = shape && !input.names && candidate ? candidate.names : entry.names;
      let similarity = names ? overlap(names, found) : 0;
      if (requested) {
        const count = shared.get(entry)!;
        similarity = count / (requested.size + Math.max(0, found.size - count));
      } else if (definitions.size > 0 && !exact) {
        // Keep the partial-match ranking, but a shared short name alone
        // cannot satisfy a qualified term. Re-exports can also rename it.
        const shared = overlap(definitions, entry.definitions);
        if (!shared && !overlap(unqualified, found)) continue;
        if (!similarity) similarity = shared;
      }
      let match = shape && candidate ? shapeRank(shape, candidate) : 0;
      if (!match && fits && shape && candidate) {
        const partial = !shape.premises && candidate.premises;
        if (fits(partial ? candidate.terms : candidate.body, partial)) {
          match = partial ? 0.5 : entry.application ? 4.5 : 5;
        }
      }
      if (!name && !exact && !similarity && !match) {
        continue;
      }
      const complete = requested !== undefined && shared.get(entry) === requested.size;
      const comparison = {
        entry,
        shape,
        qualifiedNames,
        name,
        exact,
        exactName,
        match,
        complete,
        similarity,
      };
      const rank = criteria.map((criterion) => criterion.score(comparison));
      const kind = exact || exactName ? Match.EXACT : match ? Match.SHAPE : Match.NAMES;
      ranked.push({ entry, rank, kind });
    }
    ranked.sort((a, b) => compare(a.rank, b.rank));
    // Score every checked statement, then keep the best match per declaration.
    const hits = new Map<string, Hit>();
    const shown: Entry[] = [];
    for (const { entry, kind } of ranked) {
      const { declaration, application } = entry;
      if (hits.has(declaration.id)) continue;
      shown.push(entry);
      hits.set(declaration.id, {
        ...declaration,
        ...(application && { application }),
        match: kind,
      });
      if (hits.size === 5) break;
    }
    // An unused hypothesis can also be an implicit parameter (e.g. a
    // field structure). Prefer a match that accounts for the premises.
    if (
      input.parameters &&
      shown.every((entry) => hits.get(entry.declaration.id)?.match === Match.NAMES)
    ) {
      for (const statement of input.parameters) {
        const alternative = query({ statement });
        if (alternative.cards[0] && alternative.cards[0].match !== Match.NAMES) return alternative;
      }
    }
    if (hits.size === 0) return { cards: [], message: noMatch(input, byName, byId) };
    const cards = [...hits.values()];
    if (requested && requested.size > 1) {
      const absent = [...requested.keys()].filter(
        (word) => lexical(word) && !shown.some((entry) => requested.get(word)?.has(entry)),
      );
      if (absent.length > 0) return { cards, absent };
    }
    return { cards };
  };
}

export function createQuery(cards: Lemma[], sha256: Sha256, aliases: Record<string, string> = {}) {
  const search = ranker(cards, sha256, aliases);
  return (input: Query) => search(input).cards;
}

function absenceMessage(absent: string[], results: ReturnType<typeof result>[]) {
  const words = new Set<string>();
  for (const hit of results) {
    const text = [hit.statement, hit.instead?.statement, hit.evidence?.statement, ...hit.examples];
    for (const word of tokens(text.join('\n'))) {
      words.add(word);
      for (const part of word.split('.')) words.add(part);
    }
  }
  const missing = absent.filter((word) => !words.has(word));
  if (missing.length > 0) {
    return (
      'None of these statements contains ' +
      missing.map((word) => JSON.stringify(word)).join(' or ') +
      '.'
    );
  }
}

export function createSearch(
  cards: Lemma[],
  sha256: Sha256,
  release: Release,
  aliases: Record<string, string> = {},
) {
  const search = ranker(cards, sha256, aliases);
  const resolve = createResolver(cards);
  return (input: Query) => {
    const { cards, message, absent } = search(input);
    const results = cards.map((hit) => result(hit, input, resolve(hit)));
    return searchOutput(
      release,
      input,
      results,
      absent ? absenceMessage(absent, results) : message,
    );
  };
}

export function searchOutput(
  release: Release,
  input: Query,
  results: ReturnType<typeof result>[],
  message?: string,
) {
  const readAs = input.name
    ? QueryMode.NAME
    : input.statement || input.invalid
      ? QueryMode.GOAL
      : QueryMode.USES;
  return {
    version: release.version,
    rattle: release.rattle,
    readAs,
    results,
    ...(message && { message }),
  };
}
