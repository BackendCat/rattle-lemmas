/**
 * Searches for goals from other repositories whose lemma is known, and counts how often the
 * search finds it. The acceptance check compares the counts with the published ones.
 *
 * @example
 * ```sh
 * npx tsx scripts/checks/eval.mts
 * ```
 * @module
 */

import { join } from 'node:path';
import {
  type Answer,
  applicationsOf,
  isUpstream,
  Kind,
  type Lemma,
  type Registry,
} from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { ROOT, readJson } from '../../cli/paths.mts';
import { type Query, QueryMode } from '../../cli/query/query.mts';
import { transliterate } from '../../cli/query/spelling.mts';
import type { Hit } from '../../cli/search/rank.mts';
import { createQuery } from '../../cli/search/search.mts';
import { createSubstituteLookup } from '../../cli/show/resolve.mts';
import { isPermissive } from '../harvest/licence.mts';
import { reviewedAnswers } from '../harvest/review.mts';
import { readPromoted, readSnapshot, type Snapshot } from '../harvest/reviewed-families.mts';
import { countWithin, type Measurement, measure, type RankedQuery, rankOf } from './ranks.mts';

const cards = readAllCards();
const searchPublic = createQuery(cards);
const publicSubstitute = createSubstituteLookup(cards);

/**
 * Keep each merged library statement distinct for the historical benchmark.
 * The public search groups these goals under one import. Report that rank too.
 */
const baseline = cards.flatMap(separateExample);
const searchBaseline = createQuery(baseline);
const baselineSubstitute = createSubstituteLookup(baseline);

const families = readSnapshot().filter((family) => family.expected);
if (families.length !== 123) throw new Error('Expected all 123 covered families');

if (import.meta.main) {
  evaluateAll();
}

export function evaluateAll(): Measurement[] {
  const holdout = secondOwners();
  const statements = new Map(families.map(({ id, statement }) => [id, statement]));

  const original = evaluate(
    'Original statements, separate targets',
    families.filter((family) => family.statement !== null),
  );
  listMisses(original);
  const definitions = evaluate(
    'Original definitions and fingerprint only',
    families.filter((family) => family.statement === null),
  );
  listMisses(definitions);

  const unicode = evaluate('Second owner, Unicode', holdout);
  listMisses(unicode);
  const ascii = evaluate(
    'Second owner, ASCII',
    holdout.map((family) => ({ ...family, statement: transliterate(family.statement) })),
  );
  const different = evaluate(
    'Second owner with different text',
    holdout.filter(({ id, statement }) => statement !== statements.get(id)),
  );

  const grouped = original.scores.map(({ id, groupedRank }) => ({ id, rank: groupedRank }));
  const restated = [unicode, ascii, different].map(({ label, scores }) => ({
    label,
    // The original statement of the family is a query of its own.
    scores: scores.map((score) => ({ ...score, id: `${score.id}, second owner` })),
  }));
  return [
    measureTargets(original),
    measure('Original statements, grouped imports', grouped),
    ...[definitions, ...restated].map(measureTargets),
    ...replay(),
  ];
}

/** Splits a library lemma from the first upstream statement that it was merged with. */
function separateExample(card: Lemma): Lemma[] {
  if (card.kind !== Kind.RATTLE_LEMMAS) return [card];

  const applications = applicationsOf(card);
  const example = applications.find((application) => application.copiedFrom);
  if (!example?.copiedFrom) return [card];

  const { id, name, statement, names, uses, fingerprint, copiedFrom } = example;
  return [
    { ...card, applications: [] },
    {
      ...card,
      id,
      name,
      statement,
      names,
      uses,
      fingerprint,
      copiedFrom,
      applications: applications.filter((application) => application !== example),
    },
  ];
}

interface Witness {
  id: string;
  witness: number;
  statement: string;
}

type Restated = Snapshot & { statement: string };

/** The covered families as another repository states them. */
function secondOwners(): Restated[] {
  const witnesses = readJson<Witness[]>(join(ROOT, 'data/review/holdout.json'));
  if (new Set(witnesses.map(({ id }) => id)).size !== 89 || witnesses.length !== 89) {
    throw new Error('Expected 89 independent second-owner queries');
  }
  return witnesses.map(({ id, witness, statement }) => {
    const family = families.find((candidate) => candidate.id === id);
    const source = family?.sources[witness];
    if (
      !family ||
      family.witness === null ||
      !source ||
      !isPermissive(source.licence) ||
      ownerOf(source.repo) === ownerOf(family.sources[family.witness].repo)
    ) {
      throw new Error(`Invalid second witness for ${id}`);
    }
    return { ...family, statement, witness };
  });
}

function ownerOf(repo: string): string {
  return repo.split('/')[0];
}

interface Evaluation {
  label: string;
  scores: Score[];
}

function evaluate(label: string, queries: Snapshot[]): Evaluation {
  const scores = queries.map(score);
  const targetRanks = scores.map(({ rank }) => rank);
  const importRanks = scores.map(({ importRank }) => importRank);
  const groupedRanks = scores.map(({ groupedRank }) => groupedRank);
  const privateRanks = scores.filter(({ isPrivate }) => isPrivate).map(({ rank }) => rank);

  console.log(label);
  if (privateRanks.length > 0) {
    console.log(`Hidden targets with a top-5 checked replacement ${rate(privateRanks, 5)}`);
  }
  for (const top of [5, 1]) {
    const strict = rate(targetRanks, top);
    console.log(`Top-${top} strict ${strict} | import-equivalent ${rate(importRanks, top)}`);
  }
  if (privateRanks.length > 0) {
    const [first, five] = [rate(groupedRanks, 1), rate(groupedRanks, 5)];
    console.log(`After grouping examples by import, top 1 and top 5 ${first} ${five}`);
  }

  return { label, scores };
}

interface Score {
  id: string;
  target: Lemma;

  /** The expected lemma has no public import, so the target is its checked copy. */
  isPrivate: boolean;

  rank: number;

  /** The rank in the public search, which shows one answer for each import. */
  groupedRank: number;

  /** The rank of the first answer with the same import. */
  importRank: number;

  firstAnswer: string;
}

function score(family: Snapshot): Score {
  const declaration = expectedLemma(family);
  const isPrivate = declaration.kind === Kind.RATTLE_PRIVATE;
  const target = isPrivate ? baselineSubstitute(declaration) : declaration;
  if (!target) throw new Error(`Missing checked copy for ${declaration.id}`);

  const { id, statement, names, fingerprint } = family;
  const query: Query = {
    mode: QueryMode.GOAL,
    ...(statement ? { statement } : { names, fingerprint }),
  };
  const answers = searchBaseline(query);
  const rank = rankOf(answers, (answer) => answer.id === target.id);
  const firstAnswer = answers[0]?.id ?? '(no result)';
  if (isPrivate) {
    const copy = publicSubstitute(declaration)?.id;
    const groupedRank = rankOf(searchPublic(query), (hit) => hit.id === copy);
    return { id, target, isPrivate, rank, groupedRank, importRank: rank, firstAnswer };
  }

  const importRank = rankOf(answers, (answer) => answer.imports?.[0] === target.imports?.[0]);
  return { id, target, isPrivate, rank, groupedRank: rank, importRank, firstAnswer };
}

function expectedLemma({ id, expected }: Snapshot): Lemma {
  const declaration = cards.find(
    (card) =>
      isUpstream(card) &&
      card.path === expected?.path &&
      card.line === expected.line &&
      card.name === expected.name,
  );
  if (!declaration) throw new Error(`Missing upstream target for ${id}`);
  return declaration;
}

function rate(ranks: number[], top: number): string {
  const hits = countWithin(ranks, top);
  return `${hits}/${ranks.length} (${((100 * hits) / ranks.length).toFixed(1)}%)`;
}

function listMisses({ scores }: Evaluation) {
  const misses = scores.filter(({ target, rank }) => !target.imports?.[0] || rank !== 1);
  console.log(`All top-1 import misses (${misses.length}). A dash means outside the top five.`);
  console.log('Family | Target visibility | Target rank | Expected | First answer');
  for (const { id, target, rank, firstAnswer } of misses) {
    console.log([id, target.kind, rank || '-', target.id, firstAnswer].join(' | '));
  }
  console.log();
}

function measureTargets({ label, scores }: Evaluation): Measurement {
  return measure(label, scores);
}

interface IndexedGoal {
  goal: Answer | Registry;
  id: string;
}

/**
 * Applications share their declaration's search result. Report separately
 * whether the result selected that specific checked application.
 */
function replay(): Measurement[] {
  const indexed = cards.flatMap(goalsOf);
  const cardQueries: RankedQuery[] = [];
  const goalQueries: RankedQuery[] = [];
  for (const { statement, fingerprint } of [...reviewedAnswers(), ...readPromoted()]) {
    const matches = indexed.filter(({ goal }) => goal.fingerprint === fingerprint);
    if (!statement || matches.length !== 1) {
      throw new Error(`Missing or ambiguous replay goal ${fingerprint}`);
    }
    const [{ goal, id }] = matches;
    if (!goal.checked) throw new Error(`Unchecked replay goal ${id}`);

    const hits = searchPublic({ mode: QueryMode.GOAL, statement });
    const selectsGoal = (hit: Hit) =>
      hit.id === id && (hit.application ?? hit).fingerprint === fingerprint;
    const query = `${id}, goal ${fingerprint.slice(0, 12)}`;
    cardQueries.push({ id: query, rank: rankOf(hits, (hit) => hit.id === id) });
    goalQueries.push({ id: query, rank: rankOf(hits, selectsGoal) });
  }

  const cardRanks = cardQueries.map(({ rank }) => rank);
  const goalRanks = goalQueries.map(({ rank }) => rank);
  const total = cardQueries.length;
  console.log(`Replay of indexed goals (${total} reviewed answers and promotions combined)`);
  for (const top of [5, 1]) {
    console.log(
      `Top-${top} target card ${rate(cardRanks, top)} | exact goal ${rate(goalRanks, top)}`,
    );
  }

  return [
    measure('Replay of reviewed examples and promotions, supplying lemma', cardQueries),
    measure('Replay, exact goal selected', goalQueries),
  ];
}

function goalsOf(card: Lemma): IndexedGoal[] {
  const { id } = card;
  const applications = applicationsOf(card).map((goal) => ({ goal, id }));
  const isGoal = card.kind === Kind.RATTLE_LEMMAS || card.kind === Kind.TACTIC;
  return isGoal ? [{ goal: card, id }, ...applications] : applications;
}
