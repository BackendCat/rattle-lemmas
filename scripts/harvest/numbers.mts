/**
 * Counts what became of every queued family, after checking that the counts reconcile with
 * the reviews, the retirements and the index.
 *
 * Prints the summary. `--refresh` takes the scan from `.cache/harvest-result.json`, if there
 * is one, and writes `data/harvest-summary.json`. Exits with 1 when something does not
 * reconcile. Importing this file runs the same checks and gives the summary to CI.
 *
 * @example
 * npx tsx scripts/harvest/numbers.mts --refresh
 * @module
 */

import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { declarationOf, isFamily, Kind } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { ROOT, readJson } from '../../cli/paths.mts';
import { readPromoted, readSnapshot } from '../index/index-ecosystem.mts';
import { reviewedId } from '../library/answers.mts';
import { FamilyStatus, type Queued } from './candidates.mts';
import { countOutcomes, type Outcomes, type ReviewedFamily, ReviewKind } from './outcomes.mts';
import {
  checkLocations,
  checkRetirementHeads,
  readBaseline,
  readQueue,
  readRetirements,
  readWitnesses,
  reviewedAnswers,
} from './review.mts';
import { HARVEST_RESULT_PATH, type HarvestResult } from './state.mts';

export interface HarvestSummary {
  scan: HarvestResult;
  retired: string[];
  originalFamilies: number;
  families: number;
  outcomes: Outcomes;
  upstream: { applications: number; public: number; hidden: number };
  registry: { applications: number; promotions: number; direct: number };
}

const summaryPath = join(ROOT, 'data/harvest-summary.json');
const refresh = process.argv.includes('--refresh');

const baseline = readBaseline();
const queue = readQueue();
const cards = readAllCards();
const answers = reviewedAnswers();
const promotions = readPromoted();

const { outcomes, families } = countOutcomes(queue, answers, promotions);
const upstream = { applications: 0, public: 0, hidden: 0 };
const registry = { applications: 0, promotions: 0, direct: 0 };
for (const family of families) {
  if (family.kind === ReviewKind.ANSWER) {
    countAnswer(family.status);
  } else {
    countDeclaration(family);
  }
}
if (
  answers.length !== outcomes.tactic + upstream.applications + registry.applications ||
  registry.promotions !== promotions.length
) {
  throw new Error('Missing reviewed rows');
}

const scan = readScan();
const retired = checkedRetirements();
const counted = Object.values(outcomes).reduce((total, count) => total + count);
if (
  counted !== queue.length ||
  outcomes.upstream !== upstream.applications + upstream.public + upstream.hidden ||
  outcomes.registry !== registry.applications + registry.promotions + registry.direct
) {
  throw new Error('Harvest counts do not reconcile');
}

export const summary: HarvestSummary = {
  scan,
  retired,
  originalFamilies: readSnapshot().length,
  families: queue.length,
  outcomes,
  upstream,
  registry,
};
const json = JSON.stringify(summary, null, 2);
if (refresh) writeFileSync(summaryPath, `${json}\n`);
console.log(json);

function countAnswer(status: FamilyStatus) {
  if (status === FamilyStatus.UPSTREAM) upstream.applications++;
  if (status === FamilyStatus.REGISTRY) registry.applications++;
}

function countDeclaration({ row, status, kind }: ReviewedFamily) {
  const { fingerprint } = row;
  const declared = cards.filter((card) => card.fingerprint === fingerprint && !isFamily(card));
  switch (status) {
    case FamilyStatus.KNOWN:
      checkKnown(row);
      return;
    case FamilyStatus.UPSTREAM:
      if (declared.some((card) => card.kind === Kind.RATTLE)) {
        upstream.public++;
      } else if (declared.some((card) => card.kind === Kind.RATTLE_PRIVATE)) {
        upstream.hidden++;
      } else {
        throw new Error(`Unresolved family ${fingerprint}`);
      }
      return;
    case FamilyStatus.REGISTRY: {
      const isChecked = declared.some(
        (card) =>
          card.kind === Kind.RATTLE_LEMMAS || (card.kind === Kind.TACTIC && card.copiedFrom),
      );
      if (!isChecked) throw new Error(`Unresolved family ${fingerprint}`);
      if (kind === ReviewKind.PROMOTION) {
        registry.promotions++;
      } else {
        registry.direct++;
      }
      return;
    }
    case FamilyStatus.TACTIC:
      throw new Error(`Unresolved family ${fingerprint}`);
    case FamilyStatus.NEW:
    case FamilyStatus.LINK_ONLY:
      return;
  }
}

function checkKnown({ fingerprint, family, target }: Queued) {
  const link = cards.filter(isFamily).find((card) => card.fingerprint === fingerprint);
  const declaration = link && declarationOf(link);
  const recordedTarget = target && link?.library ? reviewedId(target) : target;
  if (
    (!link && !baseline.includes(fingerprint)) ||
    family !== link?.id ||
    recordedTarget !== declaration
  ) {
    throw new Error(`Unresolved prior evidence ${fingerprint}`);
  }
}

function readScan(): HarvestResult {
  if (refresh && existsSync(HARVEST_RESULT_PATH)) return readJson(HARVEST_RESULT_PATH);
  return readJson<HarvestSummary>(summaryPath).scan;
}

function checkedRetirements() {
  const savedWitnesses = readWitnesses();
  checkLocations([], queue, savedWitnesses);

  const retirements = readRetirements();
  for (const entry of retirements) checkRetirementHeads(entry, queue, savedWitnesses);

  const fingerprints = retirements.map((entry) => entry.fingerprint);
  if (
    new Set(fingerprints).size !== fingerprints.length ||
    promotions.some((promotion) => fingerprints.includes(promotion.fingerprint))
  ) {
    throw new Error('Invalid retired family');
  }
  return fingerprints;
}
