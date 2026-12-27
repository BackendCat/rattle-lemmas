/**
 * Reads `data/index/` and checks it, so that a damaged installation is reported with the file
 * and line instead of failing somewhere in the search.
 * @module
 */

import { join } from 'node:path';
import { ROOT, readJson } from '../paths.mts';
import {
  type Application,
  applicationsOf,
  IdPrefix,
  isAnswer,
  isFamily,
  isUpstream,
  Kind,
  type Lemma,
} from './card.mts';
import { RecordError, readRecords } from './jsonl.mts';
import { RETIREMENTS_PATH, retirementsSchema } from './retirements.mts';

const DIRECTORY = join(ROOT, 'data/index');

/**
 * The cards of one area or of all, without harvested proofs that have retired. A declaration
 * with the same statement stays, because it does not depend on the harvest.
 */
export function readIndex(area?: string): Lemma[] {
  const retirements = retirementsSchema.parse(readJson(RETIREMENTS_PATH));
  const retired = new Set(retirements.map(({ fingerprint }) => fingerprint));
  const isCurrent = ({ fingerprint }: Lemma | Application) => !retired.has(fingerprint);

  return readAllCards(area)
    .filter((card) => !isHarvested(card) || isCurrent(card))
    .map((card) => {
      const applications = applicationsOf(card);
      return applications.every(isCurrent)
        ? card
        : { ...card, applications: applications.filter(isCurrent) };
    });
}

function isHarvested(card: Lemma): boolean {
  return card.kind === Kind.TACTIC || (isFamily(card) && !card.library);
}

/** The same with retired proofs, which audits and the harvest still need. */
export function readAllCards(area?: string): Lemma[] {
  const counts = readAreaCounts(join(DIRECTORY, 'areas.json'));
  if (area !== undefined && !Object.hasOwn(counts, area)) {
    throw new Error(`Unknown lemma area: ${area}`);
  }
  const areas = area === undefined ? Object.keys(counts) : [area];
  const ids = new Set<string>();
  return areas.flatMap((name) => readArea(name, counts[name], ids)).sort(inScanOrder);
}

export function readAreaCounts(path: string): Record<string, number> {
  const counts = readJson<Record<string, number>>(path);
  if (
    !isObject(counts) ||
    Array.isArray(counts) ||
    Object.keys(counts).length === 0 ||
    Object.values(counts).some((count) => !Number.isSafeInteger(count) || count <= 0)
  ) {
    throw new Error('Cannot read data/index/areas.json. Reinstall rattle-lemmas.');
  }
  return counts;
}

/** Reads one file and adds its ids to `ids`, which are unique across areas. */
function readArea(area: string, count: number, ids: Set<string>): Lemma[] {
  const path = join(DIRECTORY, `${area}.jsonl`);
  const cards: Lemma[] = [];

  try {
    for (const { value: card } of readRecords<Lemma>(path, { count })) {
      const problem = problemWith(card, area, ids);
      if (problem) {
        throw new RecordError(path, ` line ${cards.length + 1}: ${problem}`);
      }
      ids.add(card.id);
      cards.push(card);
    }
    return cards;
  } catch (error) {
    const detail = error instanceof RecordError ? error.detail : '';
    throw new Error(`Cannot read data/index/${area}.jsonl${detail}. Reinstall rattle-lemmas.`);
  }
}

function problemWith(card: Lemma, area: string, ids: ReadonlySet<string>): string | undefined {
  if (typeof card.id !== 'string' || !card.id) return 'Missing id';
  if (ids.has(card.id)) return `Duplicate id ${card.id}`;
  if (!isValid(card)) return `Invalid card ${card.id}`;
  return card.area !== area ? `Wrong area for ${card.id}` : undefined;
}

/** Checks the fields that search and output rely on. */
function isValid(card: Lemma | Application): boolean {
  if (!hasCommonFields(card)) return false;
  if (isFamily(card)) {
    const { statement, witness, sources } = card;
    const hasStatement = statement === null || typeof statement === 'string';
    return hasStatement && (witness === null || Boolean(sources[witness]));
  }

  if (typeof card.statement !== 'string') {
    return false;
  }
  if (card.kind === Kind.RATTLE_PRIVATE) {
    return true;
  }
  if (!isStrings(card.imports) || !isObject(card.mount)) {
    return false;
  }
  if (isAnswer(card)) {
    return typeof card.proof === 'string' && isStrings(card.parameters);
  }

  if (card.kind === Kind.RATTLE_LEMMAS && card.phrases !== undefined && !isStrings(card.phrases)) {
    return false;
  }
  return Boolean(card.publicRoute) && areExamples(applicationsOf(card));
}

function hasCommonFields(card: Lemma | Application): boolean {
  return (
    Object.values(Kind).includes(card.kind) &&
    typeof card.name === 'string' &&
    typeof card.fingerprint === 'string' &&
    typeof card.checked === 'boolean' &&
    isStrings(card.names) &&
    (card.uses === undefined || isStrings(card.uses)) &&
    Array.isArray(card.sources) &&
    card.sources.every((source) => typeof source?.repo === 'string')
  );
}

function areExamples(applications: Application[]): boolean {
  return (
    Array.isArray(applications) &&
    applications.every((example) => isObject(example) && isAnswer(example) && isValid(example))
  );
}

function isStrings(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}

/**
 * Orders declarations by their place in Rattle and everything else by id. Equally good matches
 * are shown in this order, so it must not change when a display name does.
 */
function inScanOrder(left: Lemma, right: Lemma): number {
  if (isUpstream(left) && isUpstream(right)) {
    if (left.path === right.path) return left.line - right.line;
    return left.path < right.path ? -1 : 1;
  }
  if (isUpstream(left)) return -1;
  if (isUpstream(right)) return 1;
  return scanKey(left).localeCompare(scanKey(right), 'en', { numeric: true });
}

function scanKey(card: Lemma): string {
  const isOwnAnswer = card.kind === Kind.TACTIC && !card.copiedFrom;
  return isOwnAnswer ? `${IdPrefix.ANSWER}${card.fingerprint}` : card.id;
}
