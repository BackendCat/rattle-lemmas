/**
 * Prints the body of a harvest pull request, after checking that the harvest only added
 * evidence or revived families.
 *
 * Reads the refreshed `data/harvest/summary.json`, the other harvest files with their
 * committed versions, and `.cache/harvest-review.json`. Needs `REVIEW_URL`, the address of
 * the uploaded evidence, and the `GITHUB_*` variables of the run. Writes only to standard
 * output. Exits with 1 on any other change.
 *
 * @example
 * npx tsx scripts/harvest/harvest-pr.mts > harvest.md
 * @module
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readJson } from '../../cli/paths.mts';
import { addedItems, addedRecords, committed } from './append-only.mts';
import { pastRetirementsSchema, reviewEvidenceSchema } from './evidence.mts';
import type { HarvestSummary } from './numbers.mts';
import {
  EVIDENCE_PATH,
  QUEUE_FILE,
  type QueueEvidence,
  queueWitnesses,
  readQueue,
  readRetirements,
  sourceLocation,
  WITNESSES_FILE,
  type Witness,
  witnessKey,
} from './review.mts';

const summaryFile = 'data/harvest/summary.json';
const { scan, families, outcomes } = readJson<HarvestSummary>(join(ROOT, summaryFile));
const previous: HarvestSummary = JSON.parse(committed(summaryFile));
const newFamilies = addedRecords(QUEUE_FILE);
const { items: witnesses, added: newWitnesses } = addedItems<Witness>(WITNESSES_FILE);

const revived = revivedFamilies();
if (revived.length > 0) {
  checkRevivals(revived);
}

const hasAdditions = newFamilies > 0 || newWitnesses > 0 || revived.length > 0;
if (!hasAdditions || families - previous.families !== newFamilies) {
  throw new Error('Expected only additions or revivals');
}

const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, REVIEW_URL } =
  process.env;
if (!REVIEW_URL) throw new Error('Missing review artifact URL');
const repoUrl = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}`;
const runUrl = `${repoUrl}/actions/runs/${GITHUB_RUN_ID}/attempts/${GITHUB_RUN_ATTEMPT}`;

if (scan.pending || scan.missed) {
  console.log(
    `**Partial scan.** Unread repositories ${scan.pending}, missed lookups ${scan.missed}.\n`,
  );
}
const revivalItems = revived.map(
  (family) => `- [ ] Review revived family \`${family}\` against the returning witness.\n`,
);
console.log(`| Harvest | Count |
| --- | ---: |
| Repositories seen | ${scan.repositoriesSeen} |
| Unread repositories | ${scan.pending} |
| Net families added relative to main | ${newFamilies} |
| Additional locations for existing families | ${newWitnesses} |
| Revived families | ${revived.length} |
| Baseline or family matches | ${outcomes.known} |
| Families with status \`new\` | ${outcomes.new} |

[The harvest run](${runUrl}) passed \`npm run ci\` on these changes, including the installed package test.
A maintainer may need to approve the separate PR workflow.

Review against [the maintenance guide](${repoUrl}/blob/HEAD/docs/MAINTAINING.md#keeping-the-library-current).

${revivalItems.join('')}- [ ] Compare fingerprints, premises, conclusions and imports with existing hits.
- [ ] Check [witness locations, proof hashes and normalized lengths](${REVIEW_URL}).
- [ ] For new families verify two owners, distinct proofs and the shortest permitted copy in this scan.
- [ ] Review additional locations separately. Keep existing rows and withheld text unchanged.
- [ ] Leave promotion for a separate manual review of the proof, licence and notices.`);

function revivedFamilies() {
  const before = pastRetirementsSchema.parse(
    JSON.parse(committed('data/harvest/retirements.json')),
  );
  const after = readRetirements();
  const active = new Set(after.map((entry) => entry.fingerprint));

  const kept = before.filter((entry) => active.has(entry.fingerprint));
  if (JSON.stringify(kept) !== JSON.stringify(after)) {
    throw new Error('Changed retirements beyond revival');
  }
  return before.map((entry) => entry.fingerprint).filter((family) => !active.has(family));
}

function checkRevivals(fingerprints: string[]) {
  const queue = readQueue();
  const evidence = existsSync(EVIDENCE_PATH)
    ? reviewEvidenceSchema.parse(readJson(EVIDENCE_PATH))
    : [];
  for (const fingerprint of fingerprints) {
    const row = queue.find((queued) => queued.fingerprint === fingerprint);
    const returning = evidence.filter((item) => item.fingerprint === fingerprint);
    if (!row || returning.length === 0) {
      throw new Error(`Missing revival evidence for ${fingerprint}`);
    }

    const saved = witnesses.filter((witness) => witness.fingerprint === fingerprint);
    const recorded = [...queueWitnesses(row), ...saved];
    for (const item of returning) {
      if (recorded.some((witness) => isRecordedAs(witness, item))) continue;
      throw new Error(
        `Unrecorded revival source for ${fingerprint} at ${sourceLocation(item.source)}`,
      );
    }
  }
}

/** A later commit can move a proof to another line. Within the recorded commit it cannot. */
function isRecordedAs(witness: Witness, { fingerprint, source, proofSha256 }: QueueEvidence) {
  if (witnessKey(witness) !== witnessKey({ fingerprint, source, proof: proofSha256 })) {
    return false;
  }
  return witness.source.commit !== source.commit || witness.source.line === source.line;
}
