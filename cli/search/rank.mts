/**
 * Ranks the lemmas of the index for one query: find what is worth comparing, compare it, and
 * keep the best statement of each declaration. The query comes from `query/plan.mts`, and
 * `reply.mts` turns the ranking into what users see.
 * @module
 */

import type { Application, Lemma } from '../catalog/card.mts';
import { findCard } from '../catalog/renames.mts';
import { lastComponent } from '../catalog/syntax.mts';
import {
  type GoalQuery,
  type NameQuery,
  type Query,
  QueryMode,
  type UsesQuery,
} from '../query/query.mts';
import {
  adviceForGoal,
  adviceForName,
  adviceForUses,
  aliasNotice,
  exportNotice,
} from './advice.mts';
import { Closeness, closenessTo } from './closeness.mts';
import { type Comparison, compareScores, overlap, scoresOf } from './criteria.mts';
import {
  createEntries,
  createVocabulary,
  declarationsOf,
  type Entry,
  isDefinitionName,
  type Origin,
} from './entries.mts';
import {
  createDefinitionLookup,
  createExportLookup,
  createGoalLookup,
  createNameLookup,
  type DefinitionLookup,
  type ExportLookup,
  type GoalLookup,
} from './lookups.mts';
import { Match } from './match.mts';
import { createSpacing, type Spacing } from './spacing.mts';
import { createTarget, type SearchTarget } from './target.mts';
import { compareUses, unusedWords } from './uses.mts';

const MAX_HITS = 5;

/** A declaration that answers the query, with the example that matched best. */
export type Hit = Lemma & { application?: Application; match: Match };

export interface Ranking {
  readonly hits: Hit[];

  /** How many declarations match as well as the last hit but were left out. */
  readonly equalMatchesNotShown?: number;

  /** Advice for a query without hits, or for a name that no hit has. */
  readonly message?: string;

  /** What the hits match, when the query as written has none. */
  readonly reading?: Query;

  /** Requested definitions that none of the hits uses. */
  readonly absent?: readonly string[];
}

/** Supplied by the caller, because a browser has no `node:crypto`. */
export type Sha256 = (input: string) => string;

/** Everything about the index that does not depend on the query. */
export interface SearchIndex {
  readonly entries: readonly Entry[];
  readonly byId: ReadonlyMap<string, Lemma>;
  readonly byName: ReadonlyMap<string, readonly Entry[]>;
  readonly usersOf: DefinitionLookup;
  readonly modulesOf: ExportLookup;
  readonly candidatesFor: GoalLookup;
  readonly withSpaces: Spacing;
  readonly vocabulary: ReadonlySet<string>;
  readonly origin: Origin;
  readonly sha256: Sha256;
}

/**
 * @param reexports - The original name of each definition and lemma that has a second one.
 * @param unlisted - The other public names of Rattle, by module.
 */
export function createRanking(
  cards: Lemma[],
  sha256: Sha256,
  reexports: Readonly<Record<string, string>> = {},
  unlisted: Readonly<Record<string, readonly string[]>> = {},
): (query: Query) => Ranking {
  const origin: Origin = (name) => (Object.hasOwn(reexports, name) ? reexports[name] : name);
  const declarations = declarationsOf(cards);
  const vocabulary = createVocabulary(declarations, Object.keys(reexports), origin);
  const entries = createEntries(declarations, vocabulary, origin);

  const index: SearchIndex = {
    entries,
    byId: new Map(cards.map((card) => [card.id, card])),
    byName: createNameLookup(entries),
    usersOf: createDefinitionLookup(entries, reexports),
    modulesOf: createExportLookup(unlisted),
    candidatesFor: createGoalLookup(entries),
    withSpaces: createSpacing(entries, vocabulary),
    vocabulary,
    origin,
    sha256,
  };
  return (query) => rank(index, query);
}

function rank(index: SearchIndex, query: Query): Ranking {
  switch (query.mode) {
    case QueryMode.NAME:
      return rankName(index, query);
    case QueryMode.USES:
      return rankUses(index, query);
    case QueryMode.GOAL:
      return rankGoal(index, query);
  }
}

function rankName(index: SearchIndex, query: NameQuery): Ranking {
  const name = query.name.trim();

  // Evidence has ids too, although it never takes part in the ranking.
  const card = findCard(index.byId, name);
  if (card) return { hits: [{ ...card, match: Match.EXACT }] };

  const named = index.byName.get(name) ?? index.byName.get(index.origin(name));
  const comparisons = (named ?? entriesWithPart(index, name)).map((entry) => ({
    entry,
    match: named ? Match.EXACT : Match.NAMES,
    closeness: Closeness.NONE,
    similarity: 0,
    usesAll: false,
  }));
  const best = keepBest(comparisons, createTarget(index, query));
  if (best.length === 0) return { hits: [], message: adviceForName(index, name) };

  const hits = best.map(toHit);
  if (named) {
    return { hits, equalMatchesNotShown: countEqualMatches(comparisons, best) };
  }

  const notice = exportNotice(index, name);
  return { hits, ...(notice && { message: notice }) };
}

function entriesWithPart(index: SearchIndex, name: string): Entry[] {
  if (!isDefinitionName(name)) return [];
  const part = name.toLowerCase();
  return index.entries.filter((entry) => entry.qualifiedName.toLowerCase().includes(part));
}

function rankUses(index: SearchIndex, query: UsesQuery): Ranking {
  const asWritten = rankDefinitions(index, query);
  if (asWritten.hits.length > 0) return asWritten;

  // Goals print local aliases of modules, as in `M.*ℤ`. A module of the index has a longer path.
  const aliased = query.names.filter((name) => name.split('.').length === 2);
  const reading: UsesQuery = {
    ...query,
    names: query.names.map((name) => (aliased.includes(name) ? lastComponent(name) : name)),
  };
  const ranking = rankDefinitions(index, reading);
  if (ranking.hits.length === 0) return asWritten;
  return { ...ranking, reading, message: aliasNotice(aliased) };
}

function rankDefinitions(index: SearchIndex, query: UsesQuery): Ranking {
  const words = [...new Set(query.names)];
  const best = keepBest(compareUses(words, index.usersOf), createTarget(index, query));
  if (best.length === 0) {
    return { hits: [], message: adviceForUses(index, query.names) };
  }

  const shown = best.map(({ entry }) => entry);
  return { hits: best.map(toHit), absent: unusedWords(words, shown, index.usersOf) };
}

function rankGoal(index: SearchIndex, query: GoalQuery): Ranking {
  if (query.isProse) return { hits: [], message: 'Paste only the AnTT goal.' };

  const asWritten = rankStatement(index, query);
  if (asWritten.hits.length > 0) return asWritten;

  const reading = readWithSpaces(index, query);
  const ranking = reading ? rankStatement(index, reading) : asWritten;
  if (!reading || ranking.hits.length === 0) {
    return { hits: [], message: adviceForGoal(query.statement, reading?.statement) };
  }
  return { ...ranking, reading, message: `Read with spaces added: ${reading.statement}` };
}

function readWithSpaces({ withSpaces }: SearchIndex, query: GoalQuery): GoalQuery | undefined {
  const statement = withSpaces(query.statement ?? '');
  if (!statement) return undefined;
  const alternatives = query.alternatives?.map((text) => withSpaces(text) ?? text);
  return { ...query, statement, ...(alternatives && { alternatives }) };
}

function rankStatement(index: SearchIndex, query: GoalQuery): Ranking {
  const target = createTarget(index, query);
  const comparisons = poolFor(index, target)
    .map((entry) => compareEntry(target, entry))
    .filter((comparison) => comparison !== undefined);
  const best = keepBest(comparisons, target);

  if (best.every(({ match }) => match === Match.NAMES)) {
    const alternative = rankAlternatives(index, query);
    if (alternative) return alternative;
  }
  return { hits: best.map(toHit), equalMatchesNotShown: countEqualMatches(comparisons, best) };
}

/** A bare goal can skip the entries that share neither words nor length with it. */
function poolFor(index: SearchIndex, target: SearchTarget): readonly Entry[] {
  const { shape, hasNames, definitions } = target;
  const isBareGoal = !hasNames && definitions.size === 0;
  return shape && isBareGoal ? index.candidatesFor(shape) : index.entries;
}

/** Returns `undefined` for an entry that has nothing to do with the goal. */
function compareEntry(target: SearchTarget, entry: Entry): Comparison | undefined {
  const isExact = target.fingerprint === entry.card.fingerprint;
  const similarity = isExact ? sharedNames(target, entry) : similarityTo(target, entry);
  if (similarity === undefined) return undefined;

  const closeness = target.shape ? closenessTo(target.shape, entry) : Closeness.NONE;
  if (!isExact && similarity === 0 && closeness === Closeness.NONE) {
    return undefined;
  }

  const looseMatch = closeness > Closeness.NONE ? Match.SHAPE : Match.NAMES;
  return {
    entry,
    match: isExact ? Match.EXACT : looseMatch,
    closeness,
    similarity,
    usesAll: false,
  };
}

/** Returns `undefined` when the entry uses none of the definitions named with their module. */
function similarityTo(target: SearchTarget, entry: Entry): number | undefined {
  const similarity = sharedNames(target, entry);
  if (target.definitions.size === 0) return similarity;

  // A re-export can rename a definition, so the short names need not overlap.
  const shared = overlap(target.definitions, entry.definitions);
  const sharesUnqualified = overlap(target.unqualified, comparedNames(target, entry)) > 0;
  if (shared === 0 && !sharesUnqualified) return undefined;
  return similarity || shared;
}

function sharedNames(target: SearchTarget, entry: Entry): number {
  return overlap(target.names, comparedNames(target, entry));
}

/** A goal is compared with the words of the statement, a list with everything it uses. */
function comparedNames({ shape, hasNames }: SearchTarget, entry: Entry): ReadonlySet<string> {
  return shape && !hasNames ? (entry.shape?.names ?? entry.names) : entry.names;
}

function keepBest(comparisons: readonly Comparison[], target: SearchTarget): Comparison[] {
  const ranked = comparisons
    .map((comparison) => ({ comparison, scores: scoresOf(comparison, target) }))
    .sort((left, right) => compareScores(left.scores, right.scores));

  const best = new Map<string, Comparison>();
  for (const { comparison } of ranked) {
    const { id } = comparison.entry.declaration;
    if (!best.has(id)) {
      best.set(id, comparison);
    }
    if (best.size === MAX_HITS) break;
  }

  return [...best.values()];
}

/** Matches by mere vocabulary do not count, because there is always one more of those. */
function countEqualMatches(comparisons: readonly Comparison[], shown: readonly Comparison[]) {
  const last = shown.at(-1);
  if (!last || last.match === Match.NAMES) return 0;

  const equal = comparisons.filter(
    ({ match, closeness }) => match === last.match && closeness === last.closeness,
  );
  const shownIds = new Set(shown.map(({ entry }) => entry.declaration.id));
  const equalIds = new Set(equal.map(({ entry }) => entry.declaration.id));
  return [...equalIds].filter((id) => !shownIds.has(id)).length;
}

function rankAlternatives(index: SearchIndex, query: GoalQuery): Ranking | undefined {
  for (const statement of query.alternatives ?? []) {
    const ranking = rankStatement(index, { mode: query.mode, statement });
    const [first] = ranking.hits;
    if (first && first.match !== Match.NAMES) return ranking;
  }
  return undefined;
}

function toHit({ entry: { declaration, application }, match }: Comparison): Hit {
  return { ...declaration, ...(application && { application }), match };
}
