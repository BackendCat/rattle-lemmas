import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Kind } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { readJson, root } from '../../cli/paths.mts';
import { promoted, readSnapshot } from '../index/index-ecosystem.mts';
import { reviewedId } from '../library/answers.mts';
import { FamilyStatus } from './candidates.mts';
import { countOutcomes, ReviewKind } from './outcomes.mts';
import {
  checkLocations,
  checkRetirementHeads,
  readQueue,
  readRetirements,
  reviewedAnswers,
  type Witness,
  witnessesPath,
} from './review.mts';
import { reviewedBaseline } from './state.mts';

const path = join(root, 'data/harvest-summary.json');
const refresh = process.argv.includes('--refresh');
const rows = readQueue();
const cards = readAllCards();
const answers = reviewedAnswers();
const promotions = promoted();
const { outcomes, families } = countOutcomes(rows, answers, promotions);
const upstream = { applications: 0, public: 0, hidden: 0 };
const registry = { applications: 0, promotions: 0, direct: 0 };
for (const { row, status, kind } of families) {
  const { fingerprint, family, target } = row;
  if (kind === ReviewKind.ANSWER) {
    if (status === FamilyStatus.UPSTREAM) upstream.applications++;
    if (status === FamilyStatus.REGISTRY) registry.applications++;
    continue;
  }
  if (status === FamilyStatus.KNOWN) {
    const link = cards.find((c) => 'witness' in c && c.fingerprint === fingerprint);
    const expected =
      link && 'witness' in link
        ? (link.library ?? ('declaration' in link ? link.declaration : undefined))
        : undefined;
    const actual =
      target && link && 'witness' in link && link.library ? reviewedId(target) : target;
    if (
      (!link && !reviewedBaseline.includes(fingerprint)) ||
      family !== link?.id ||
      actual !== expected
    ) {
      throw new Error(`Unresolved prior evidence ${fingerprint}`);
    }
    continue;
  }
  const matches = cards.filter((c) => c.fingerprint === fingerprint && !('witness' in c));
  if (status === FamilyStatus.UPSTREAM && matches.some((c) => c.kind === Kind.RATTLE)) {
    upstream.public++;
  } else if (
    status === FamilyStatus.UPSTREAM &&
    matches.some((c) => c.kind === Kind.RATTLE_PRIVATE)
  ) {
    upstream.hidden++;
  } else if (
    status === FamilyStatus.REGISTRY &&
    matches.some((c) => c.kind === Kind.RATTLE_LEMMAS || (c.kind === Kind.TACTIC && c.copiedFrom))
  ) {
    if (kind === ReviewKind.PROMOTION) {
      registry.promotions++;
    } else {
      registry.direct++;
    }
  } else if (status !== FamilyStatus.LINK_ONLY && status !== FamilyStatus.NEW) {
    throw new Error(`Unresolved family ${fingerprint}`);
  }
}
if (
  answers.length !== outcomes.tactic + upstream.applications + registry.applications ||
  registry.promotions !== promotions.length
) {
  throw new Error('Missing reviewed rows');
}

const result = join(root, '.cache/harvest-result.json');
const scan =
  refresh && existsSync(result) ? readJson(result) : readJson<{ scan: unknown }>(path).scan;
const saved = readJson<Witness[]>(witnessesPath);
checkLocations([], rows, saved);
const retired = readRetirements().map((entry) => {
  checkRetirementHeads(entry, rows, saved);
  return entry.fingerprint;
});
if (
  new Set(retired).size !== retired.length ||
  promotions.some((row) => retired.includes(row.fingerprint))
) {
  throw new Error('Invalid retired family');
}
if (
  Object.values(outcomes).reduce((a, b) => a + b) !== rows.length ||
  outcomes.upstream !== upstream.applications + upstream.public + upstream.hidden ||
  outcomes.registry !== registry.applications + registry.promotions + registry.direct
) {
  throw new Error('Harvest counts do not reconcile');
}
export const summary = {
  scan,
  retired,
  originalFamilies: readSnapshot().length,
  families: rows.length,
  outcomes,
  upstream,
  registry,
};
const json = JSON.stringify(summary, null, 2);
if (refresh) writeFileSync(path, `${json}\n`);
console.log(json);
