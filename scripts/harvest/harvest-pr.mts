import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, readJson } from '../../cli/paths.mts';
import { additions, committed, recordAdditions } from './append-only.mts';
import { pastRetirementsSchema, reviewEvidenceSchema } from './evidence.mts';
import {
  queueWitnesses,
  readQueue,
  readRetirements,
  sourceLocation,
  type Witness,
  witnessKey,
} from './review.mts';

const path = 'data/harvest-summary.json';
const { scan, families, outcomes } = readJson<{
  scan: { repositoriesSeen: number; pending: number; missed: number };
  families: number;
  outcomes: { new: number; known: number };
}>(join(ROOT, path));
const previous = JSON.parse(committed(path));
const added = recordAdditions('data/queue.jsonl');
const { rows: witnesses, added: extra } = additions<Witness>('data/harvest-witnesses.json');
const before = pastRetirementsSchema.parse(JSON.parse(committed('data/review-retirements.json')));
const after = readRetirements();
const active = new Set(after.map((row) => row.fingerprint));
if (JSON.stringify(before.filter((r) => active.has(r.fingerprint))) !== JSON.stringify(after)) {
  throw new Error('Changed retirements beyond revival');
}
const revived = before.filter((r) => !active.has(r.fingerprint));
if (revived.length > 0) {
  const queue = readQueue();
  const file = join(ROOT, '.cache/harvest-review.json');
  const evidence = existsSync(file) ? reviewEvidenceSchema.parse(readJson(file)) : [];
  for (const { fingerprint } of revived) {
    const row = queue.find((r) => r.fingerprint === fingerprint);
    const returning = evidence.filter((e) => e.fingerprint === fingerprint);
    if (!row || returning.length === 0) {
      throw new Error(`Missing revival evidence for ${fingerprint}`);
    }
    const recorded = queueWitnesses(row).concat(
      witnesses.filter((w) => w.fingerprint === fingerprint),
    );
    for (const { source, proofSha256: proof } of returning) {
      const key = witnessKey({ fingerprint, source, proof });
      if (
        !recorded.some(
          (w) =>
            witnessKey(w) === key &&
            (w.source.commit !== source.commit || w.source.line === source.line),
        )
      ) {
        throw new Error(
          `Unrecorded revival source for ${fingerprint} at ${sourceLocation(source)}`,
        );
      }
    }
  }
}
if (!(added || extra || revived.length > 0) || families - previous.families !== added) {
  throw new Error('Expected only additions or revivals');
}
const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
const review = process.env.REVIEW_URL;
if (!review) throw new Error('Missing review artifact URL');
const repo = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}`;
const run = `${repo}/actions/runs/${GITHUB_RUN_ID}/attempts/${GITHUB_RUN_ATTEMPT}`;

if (scan.pending || scan.missed) {
  console.log(
    `**Partial scan.** Unread repositories ${scan.pending}, missed lookups ${scan.missed}.\n`,
  );
}
console.log(`| Harvest | Count |
| --- | ---: |
| Repositories seen | ${scan.repositoriesSeen} |
| Unread repositories | ${scan.pending} |
| Net families added relative to main | ${added} |
| Additional locations for existing families | ${extra} |
| Revived families | ${revived.length} |
| Baseline or family matches | ${outcomes.known} |
| Families with status \`new\` | ${outcomes.new} |

[The harvest run](${run}) passed \`npm run ci\` on these changes, including the installed package test.
A maintainer may need to approve the separate PR workflow.

Review against [the maintenance guide](${repo}/blob/HEAD/docs/MAINTAINING.md#keeping-the-library-current).

${revived.map((r) => `- [ ] Review revived family \x60${r.fingerprint}\x60 against the returning witness.\n`).join('')}- [ ] Compare fingerprints, premises, conclusions and imports with existing hits.
- [ ] Check [witness locations, proof hashes and normalized lengths](${review}).
- [ ] For new families verify two owners, distinct proofs and the shortest permitted copy in this scan.
- [ ] Review additional locations separately. Keep existing rows and withheld text unchanged.
- [ ] Leave promotion for a separate manual review of the proof, licence and notices.`);
