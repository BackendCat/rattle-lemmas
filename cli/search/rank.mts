/**
 * Ranks the lemmas of the index for one query: find what is worth comparing, compare it, and
 * keep the best statement of each declaration. The query comes from `query/plan.mts`, and
 * `reply.mts` turns the ranking into what users see.
 * @module
 */

import type { Application, Lemma } from '../catalog/card.mts';
import { renamed } from '../catalog/renames.mts';
import { adviceForMiss, exportNotice } from './advice.mts';
import { Closeness, closenessTo } from './closeness.mts';
import { type Comparison, compareScores, overlap, scoresOf } from './criteria.mts';
import {
  createEntries,
  createVocabulary,
  declarationsOf,
  type Entry,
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
import { createTarget, type SearchTarget } from './target.mts';
import { compareUses, unusedWords } from './uses.mts';

const MAX_HITS = 5;

/** One reading of the user's text. Usually a single field is set. */
export interface Query {
  /** The text reads as prose, not as a goal. */
  readonly invalid?: boolean;

  /** A goal in AnTT or ASCII spelling. */
  readonly statement?: string | undefined;

  /** Other readings of the same goal, where an unused hypothesis is an implicit parameter. */
  readonly alternatives?: readonly string[] | undefined;

  /** Definitions that the lemma has to mention. */
  readonly names?: readonly string[] | undefined;

  /** The name or id of a lemma. */
  readonly name?: string | undefined;

  /** The normalized statement with its definitions, for callers that have only the hash. */
  readonly fingerprint?: string;
}

/** A declaration that answers the query, with the example that matched best. */
export type Hit = Lemma & { application?: Application; match: Match };

export interface Ranking {
  readonly hits: Hit[];

  /** Advice for a query without hits, or for a name that no hit has. */
  readonly message?: string;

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
    vocabulary,
    origin,
    sha256,
  };
  return (query) => rank(index, query);
}

function rank(index: SearchIndex, query: Query): Ranking {
  if (query.invalid) return { hits: [], message: 'Paste only the AnTT goal.' };

  // Evidence has ids too, although it never takes part in the ranking.
  const id = query.name?.trim() ?? '';
  const card = index.byId.get(renamed(id)?.new ?? id);
  if (card) return { hits: [{ ...card, match: Match.EXACT }] };

  const target = createTarget(index, query);
  const words = listedDefinitions(query);
  const comparisons = words ? compareUses(words, index.usersOf) : compareAll(index, target);
  const best = keepBest(comparisons, target);

  if (best.every(({ match }) => match === Match.NAMES)) {
    const alternative = rankAlternatives(index, query);
    if (alternative) return alternative;
  }
  if (best.length === 0) return { hits: [], message: adviceForMiss(index, query) };

  const hits = best.map(toHit);
  const notice = target.name && !target.named ? exportNotice(index, target.name) : undefined;
  if (notice) return { hits, message: notice };

  const shown = best.map(({ entry }) => entry);
  return { hits, absent: unusedWords(words ?? [], shown, index.usersOf) };
}

/** The words of a query that lists definitions and nothing else. */
function listedDefinitions({ names, statement, name, fingerprint }: Query) {
  const isOnlyList = !statement?.trim() && !name?.trim() && !fingerprint;
  return names && isOnlyList ? [...new Set(names)] : undefined;
}

function compareAll(index: SearchIndex, target: SearchTarget): Comparison[] {
  return poolFor(index, target)
    .map((entry) => compareEntry(target, entry))
    .filter((comparison) => comparison !== undefined);
}

/** A bare goal can skip the entries that share neither words nor length with it. */
function poolFor(index: SearchIndex, target: SearchTarget): readonly Entry[] {
  const { shape, named, name } = target;
  if (named) return named;
  if (name) return index.entries.filter((entry) => includesName(entry, name));

  const isBareGoal = !target.hasNames && target.definitions.size === 0;
  return shape && isBareGoal ? index.candidatesFor(shape) : index.entries;
}

function includesName({ qualifiedName }: Entry, part: string): boolean {
  return qualifiedName.toLowerCase().includes(part.toLowerCase());
}

/** Returns `undefined` for an entry that has nothing to do with the query. */
function compareEntry(target: SearchTarget, entry: Entry): Comparison | undefined {
  const isExact = target.fingerprint === entry.card.fingerprint;
  const similarity = isExact ? sharedNames(target, entry) : similarityTo(target, entry);
  if (similarity === undefined) return undefined;

  const closeness = target.shape ? closenessTo(target.shape, entry) : Closeness.NONE;
  const isRelated = isExact || similarity > 0 || closeness > 0;
  if (!isRelated && !target.name) return undefined;

  const looseMatch = closeness > 0 ? Match.SHAPE : Match.NAMES;
  const match = isExact || target.named ? Match.EXACT : looseMatch;
  return { entry, match, closeness, similarity, usesAll: false };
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

function rankAlternatives(index: SearchIndex, { alternatives = [] }: Query): Ranking | undefined {
  for (const statement of alternatives) {
    const ranking = rank(index, { statement });
    const [first] = ranking.hits;
    if (first && first.match !== Match.NAMES) return ranking;
  }
  return undefined;
}

function toHit({ entry: { declaration, application }, match }: Comparison): Hit {
  return { ...declaration, ...(application && { application }), match };
}
