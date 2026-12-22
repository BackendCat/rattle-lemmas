import type { Application, Lemma } from '../catalog/card.mts';
import { renamed } from '../catalog/renames.mts';
import { normalizeQuery, spelling } from '../query/spelling.mts';
import { fingerprintInput } from '../query/syntax.mts';
import { adviceForMiss } from './advice.mts';
import { compareScores, createClosenessTo, overlap, scores } from './criteria.mts';
import { createEntries, type Entry, lexical, type Origin } from './entries.mts';
import { definitionLookup, goalLookup, nameLookup } from './lookup.mts';
import { Match } from './match.mts';
import { describe, shortName } from './shape.mts';

export interface Query {
  invalid?: boolean;
  parameters?: string[];
  statement?: string | undefined;
  names?: string[] | undefined;
  name?: string | undefined;
  fingerprint?: string;
}

export type Hit = Lemma & { application?: Application; match: Match };

interface Ranking {
  cards: Hit[];
  message?: string;
  // Requested definitions that none of the hits uses.
  absent?: string[];
}

export type Sha256 = (input: string) => string;

const maxHits = 5;

export function createQuery(cards: Lemma[], sha256: Sha256, aliases: Record<string, string> = {}) {
  const rank = createRanking(cards, sha256, aliases);
  return (input: Query) => rank(input).cards;
}

export function createRanking(cards: Lemma[], sha256: Sha256, aliases: Record<string, string>) {
  const origin = (name: string) => (Object.hasOwn(aliases, name) ? aliases[name] : name);
  const { entries, known } = createEntries(cards, origin, Object.keys(aliases));
  const byId = new Map(cards.map((card) => [card.id, card]));
  const byName = nameLookup(entries);
  const entriesForGoal = goalLookup(entries);
  const entriesUsing = definitionLookup(entries, aliases);

  return function rank(input: Query): Ranking {
    if (input.invalid) return { cards: [], message: 'Paste only the AnTT goal.' };
    const term = input.name?.trim();
    // Evidence records can be addressed directly without entering goal rankings.
    const record = term && byId.get(renamed(term)?.new ?? term);
    if (record) return { cards: [{ ...record, match: Match.EXACT }] };

    const wanted = describeQuery(input, known, origin, sha256);
    const named = term ? byName.get(term) : undefined;
    const name = term && (named || lexical(term)) ? term : undefined;
    const usesOnly = input.names && !wanted.shape && !input.fingerprint && !term;
    const request = usesOnly ? requestDefinitions(input.names ?? [], entriesUsing) : undefined;

    function pool() {
      if (request) return request.shared.keys();
      if (named) return named;
      const goalOnly = !input.names && !input.fingerprint && wanted.definitions.size === 0;
      return wanted.shape && goalOnly ? entriesForGoal(wanted.shape) : entries;
    }

    const ranked: Ranked[] = [];
    for (const entry of pool()) {
      if (name && !named && !entry.qualified.toLowerCase().includes(name.toLowerCase())) continue;
      const exact = wanted.fingerprint === entry.card.fingerprint;
      const similarity = request
        ? requestSimilarity(request, entry)
        : vocabularySimilarity(wanted, entry, exact);
      if (similarity === undefined) continue;
      const closeness = wanted.closenessTo?.(entry) ?? 0;
      if (!name && !exact && !similarity && !closeness) continue;

      const comparison = {
        entry,
        shape: wanted.shape,
        qualifiedNames: wanted.qualifiedNames,
        name,
        exact,
        byName: Boolean(named),
        closeness,
        complete: request !== undefined && request.shared.get(entry) === request.uses.size,
        similarity,
      };
      ranked.push({ entry, scores: scores(comparison), match: matchKind(comparison) });
    }

    const best = bestPerDeclaration(ranked);
    // An unused hypothesis can also be an implicit parameter (e.g. a
    // field structure). Prefer a match that accounts for the premises.
    if (input.parameters && best.every(({ match }) => match === Match.NAMES)) {
      for (const statement of input.parameters) {
        const alternative = rank({ statement });
        if (alternative.cards[0] && alternative.cards[0].match !== Match.NAMES) return alternative;
      }
    }
    if (best.length === 0) return { cards: [], message: adviceForMiss(input, byName, byId) };

    const hits = best.map(toHit);
    const absent = request && request.uses.size > 1 ? unusedWords(request, best) : [];
    return absent.length > 0 ? { cards: hits, absent } : { cards: hits };
  };
}

type WantedQuery = ReturnType<typeof describeQuery>;

function describeQuery(input: Query, known: ReadonlySet<string>, origin: Origin, sha256: Sha256) {
  const statement = input.statement && normalizeQuery(input.statement);
  const shape = statement ? describe(statement, known, true) : undefined;
  const isQualified = (name: string) => name.includes('.') && lexical(name);
  const terms = input.names ?? shape?.references ?? [];

  return {
    shape,
    closenessTo: shape && createClosenessTo(shape),
    fingerprint:
      input.fingerprint ??
      (statement && sha256(fingerprintInput(statement, input.names?.map(spelling)))),
    // Without explicit names, compare the words of the statements themselves.
    fromStatement: shape !== undefined && !input.names,
    names: input.names
      ? new Set(input.names.map(spelling).filter(lexical).map(shortName))
      : shape?.names,
    qualifiedNames: new Set(input.names?.filter(isQualified).map(origin)),
    definitions: new Set(terms.filter(isQualified).map(origin)),
    unqualified: new Set(
      terms
        .filter((name) => !name.includes('.'))
        .map(spelling)
        .map(shortName),
    ),
  };
}

// Undefined rules the entry out.
function vocabularySimilarity(
  wanted: WantedQuery,
  entry: Entry,
  exact: boolean,
): number | undefined {
  const found = wanted.fromStatement && entry.shape ? entry.shape.names : entry.names;
  const similarity = wanted.names ? overlap(wanted.names, found) : 0;
  if (wanted.definitions.size === 0 || exact) return similarity;

  // Keep the partial-match ranking, but a shared short name alone
  // cannot satisfy a qualified term. Re-exports can also rename it.
  const shared = overlap(wanted.definitions, entry.definitions);
  if (!shared && !overlap(wanted.unqualified, found)) return;
  return similarity || shared;
}

type DefinitionRequest = ReturnType<typeof requestDefinitions>;

function requestDefinitions(words: string[], entriesUsing: ReturnType<typeof definitionLookup>) {
  const uses = new Map(words.map((word) => [word, entriesUsing(word)]));
  // Operators can occur in the shown hits even though they cannot
  // select candidates on their own.
  const shared = new Map<Entry, number>();
  for (const [word, users] of uses) {
    if (!users || !lexical(word)) continue;
    for (const entry of users) shared.set(entry, (shared.get(entry) ?? 0) + 1);
  }
  return { uses, shared };
}

function requestSimilarity({ uses, shared }: DefinitionRequest, entry: Entry): number {
  const count = shared.get(entry) ?? 0;
  return count / (uses.size + Math.max(0, entry.names.size - count));
}

function unusedWords({ uses }: DefinitionRequest, shown: Ranked[]) {
  return [...uses.keys()].filter(
    (word) => lexical(word) && !shown.some(({ entry }) => uses.get(word)?.has(entry)),
  );
}

interface Ranked {
  entry: Entry;
  scores: number[];
  match: Match;
}

function matchKind({
  exact,
  byName,
  closeness,
}: {
  exact: boolean;
  byName: boolean;
  closeness: number;
}): Match {
  if (exact || byName) return Match.EXACT;
  return closeness > 0 ? Match.SHAPE : Match.NAMES;
}

// Every checked statement is scored. Keep the best one of each declaration.
function bestPerDeclaration(ranked: Ranked[]): Ranked[] {
  ranked.sort((a, b) => compareScores(a.scores, b.scores));
  const best = new Map<string, Ranked>();
  for (const candidate of ranked) {
    const { id } = candidate.entry.declaration;
    if (!best.has(id)) best.set(id, candidate);
    if (best.size === maxHits) break;
  }
  return [...best.values()];
}

function toHit({ entry: { declaration, application }, match }: Ranked): Hit {
  return { ...declaration, ...(application && { application }), match };
}
