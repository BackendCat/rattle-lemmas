import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { writeRecords } from '../../cli/catalog/jsonl.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import {
  RETIREMENTS_PATH,
  retirementSchema,
  validateRepo,
} from '../../cli/catalog/retirements.mts';
import { CHECKOUT, ROOT, readJson, UPSTREAM, verifyCheckout } from '../../cli/paths.mts';
import { promoted } from '../index/index-ecosystem.mts';
import { additions, recordAdditions } from './append-only.mts';
import { group } from './candidates.mts';
import { validateState } from './checkpoint.mts';
import { cloneAndScan, type Scan, scanTree } from './corpus.mts';
import { discover, github, type Push, stamp } from './github.mts';
import { countOutcomes } from './outcomes.mts';
import {
  checkLocations,
  checkRetirementHeads,
  propose,
  queuePath,
  queueWitnesses,
  readQueue,
  readRetirements,
  requireComplete,
  reviewedAnswers,
  type Witness,
  witnessesPath,
  witnessKey,
} from './review.mts';
import { failedRead, initial, REVIEWED_BASELINE, record, scanResult, schedule } from './state.mts';

const {
  values: { 'extraction-change': extractionChange, ...values },
} = parseArgs({
  options: {
    weekly: { type: 'boolean' },
    'review-update': { type: 'string' },
    'review-retire': { type: 'string' },
    'extraction-change': { type: 'string' },
    seed: { type: 'string' },
    landscape: { type: 'string' },
    retry: { type: 'string', multiple: true },
  },
});
const cache = join(ROOT, '.cache/harvest.json');
const weekly = values.weekly ?? false;
const retire = values['review-retire'];
if (extractionChange !== undefined && !retire) {
  throw new Error('--extraction-change requires retirement');
}
if (weekly && Object.keys(values).length !== 1) {
  throw new Error('Weekly discovery takes no local inputs');
}
const state = !weekly && existsSync(cache) ? validateState(readJson(cache)) : initial();
const cards = readAllCards();
const prior = readQueue();
const saved = readJson<Witness[]>(witnessesPath);
const retirements = readRetirements();
const retired = new Set(retirements.map((r) => r.fingerprint));
const matchesRetirement = (scan: Scan) => scan.candidates.some((c) => retired.has(c.fingerprint));

function write(path: string, data: unknown, indent?: number) {
  const temporary = `${path}.${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify(data, null, indent)}\n`);
  renameSync(temporary, path);
}

function saveState() {
  if (!weekly) write(cache, validateState(state));
}

verifyCheckout();
const tree = execFileSync('git', ['ls-tree', '-rz', UPSTREAM], {
  cwd: CHECKOUT,
  encoding: 'utf8',
  maxBuffer: 64 << 20,
});
const pinned = new Set(
  tree
    .split('\0')
    .filter((line) => line.endsWith('.antt'))
    .map((line) => line.slice(12, line.indexOf('\t'))),
);
const candidates = () => Object.values(state.seen).flatMap((row) => row.candidates);
const families = () => group(candidates(), cards, new Set(REVIEWED_BASELINE));

const reviewed = reviewedAnswers();
const promotions = promoted();
const key = retire ?? values['review-update'];
if (key !== undefined) {
  const row = prior.find((r) => r.fingerprint === key);
  if (Object.keys(values).length !== 1 || !row) {
    throw new Error('Review one exact queue fingerprint');
  }
  if (retire && promotions.some((r) => r.fingerprint === key)) {
    throw new Error('Retiring a checked declaration needs a separate review');
  }
  if (retirements.some((r) => r.fingerprint === key)) throw new Error('Family already retired');
  if (retire) {
    checkLocations(candidates(), prior, saved);
    const scan = requireComplete(state, row, saved);
    if (candidates().some((c) => c.fingerprint === key)) throw new Error('Family still present');
    const entry = retirementSchema.parse({
      fingerprint: key,
      date: stamp(Date.now()),
      reason: 'no witnesses found in a complete scan',
      scan,
      extractionChange,
    });
    checkRetirementHeads(entry, prior, saved);
    write(RETIREMENTS_PATH, [...retirements, entry], 2);
  } else {
    requireComplete(state, row, saved);
    const added = recordAdditions('data/queue.jsonl');
    const keep = prior.indexOf(row);
    if (keep < prior.length - added) throw new Error('Cannot replace a committed queue row');
    const current = families().find((r) => r.fingerprint === key);
    if (
      !current ||
      reviewed.some((r) => r.fingerprint === key) ||
      promotions.some((r) => r.fingerprint === key)
    ) {
      throw new Error('Expected an unreviewed live family');
    }

    // Earlier batches may already have saved some of the full scan's witnesses.
    const included = new Set(queueWitnesses(current).map(witnessKey));
    const { added: extra } = additions('data/harvest-witnesses.json');
    const displaced = queueWitnesses(row).filter((witness) => !included.has(witnessKey(witness)));

    // A failed queue write leaves exactly these witnesses at the end of the extras.
    // Replay only that uncommitted suffix, including the original source locations.
    const retry =
      displaced.length > 0 &&
      displaced.length <= extra &&
      isDeepStrictEqual(saved.slice(-displaced.length), displaced);
    const previous = retry ? saved.slice(0, -displaced.length) : saved;
    checkLocations(candidates(), prior, previous);
    const retained = previous.filter((witness, i) => {
      if (!included.has(witnessKey(witness))) return true;
      if (i < saved.length - extra) throw new Error('Cannot replace a committed harvest witness');
      return false;
    });
    const rows = prior.map((r) => (r === row ? current : r));
    const witnesses = retained.concat(displaced);
    checkLocations([], rows, witnesses);
    if (retained.length !== saved.length || displaced.length > 0) {
      write(witnessesPath, witnesses, 2);
    }
    writeRecords(queuePath, rows.slice(keep), { keep });
  }
  process.exit(0);
}

mkdirSync(join(ROOT, '.cache'), { recursive: true });

// Import the previous sample from its local Git objects, without a GitHub request.
if (values.seed) {
  if (existsSync(cache)) throw new Error('Cannot seed an existing harvest');
  const sample = readJson<(Push & { rev: string })[]>(join(values.seed, 'sample.json'));
  for (const row of sample) {
    const directory = join(values.seed, 'clones', validateRepo(row.repo).replace('/', '__'));
    record(state, row, scanTree(directory, row.repo, row.rev, pinned));
  }
  saveState();
  console.log('Seeded', sample.length, 'heads and', families().length, 'repeated fingerprints');
  process.exit(0);
}

const local = new Map<string, { pushed: string; commit: string }>();
if (values.landscape) {
  const pushes = readJson<{ fullName: string; pushedAt: string }[]>(
    join(values.landscape, 'clones/.landscape-search.json'),
  );
  const dates = new Map(pushes.map((p) => [p.fullName, p.pushedAt]));
  const text = readFileSync(join(values.landscape, 'landscape.md'), 'utf8');
  for (const [, repo, commit] of text.matchAll(
    /github\.com\/([\w.-]+\/[\w.-]+)\/tree\/([a-f0-9]{64}|[a-f0-9]{40})/g,
  )) {
    const pushed = dates.get(repo);
    if (pushed) local.set(repo, { pushed, commit });
  }
}

async function nextBatch() {
  if (values.retry) {
    const pending = state.pending.filter((row) => values.retry!.includes(row.repo));
    if (pending.length !== values.retry.length || pending.length > 300) {
      throw new Error('Expected pending repos');
    }
    return pending;
  }
  const until = stamp(Date.now());
  const known = new Set([...Object.keys(state.seen), ...state.lookups]);
  for (const row of prior) {
    for (const source of [row.source, ...row.witnesses]) known.add(source.repo.toLowerCase());
  }
  for (const { source } of saved) known.add(source.repo.toLowerCase());
  const found = await discover(state.since, until, known, state.lookups);
  state.lookups = found.missed;
  // A checkout can acquire a retirement while retaining a pre-retirement scan.
  // Request confirmation even without a new push. Keep existing retry state.
  for (const scan of Object.values(state.seen)) {
    const match = scan.candidates.find((c) => retired.has(c.fingerprint));
    if (match) state.pending.push({ repo: match.source.repo, pushed: scan.pushed });
  }
  const batch = schedule(state, found.pushes, until, weekly);
  if (state.lookups.length > 0) state.discovered = false;
  saveState();
  console.log(
    'Discovered',
    found.pushes.length,
    'repos through',
    until,
    'missed lookups',
    state.lookups.length,
  );
  return batch;
}

const batch = await nextBatch();
const updated: Scan[] = [];
const confirmed = new Set<string>();
let reused = 0;
let cloned = 0;
let unchanged = 0;
async function scan(push: Push) {
  const { repo, pushed } = push;
  let previous: Scan | undefined = state.seen[repo.toLowerCase()];
  const cached = local.get(repo);
  if (cached?.pushed === pushed && values.landscape) {
    reused++;
    previous = scanTree(
      join(values.landscape, 'clones', repo.replace('/', '__')),
      repo,
      cached.commit,
      pinned,
    );
    if (!matchesRetirement(previous)) return previous;
  }
  if (previous?.commit) {
    const response = await github(
      `repos/${validateRepo(repo)}/commits/HEAD`,
      'application/vnd.github.sha',
    );
    if ((await response.text()).trim() === previous.commit) return previous;
  }
  cloned++;
  return cloneAndScan(repo, pinned);
}

const failures: string[] = [];
for (let i = 0; i < batch.length; i += 2) {
  const pair = batch.slice(i, i + 2);
  const scans = await Promise.allSettled(pair.map(scan));
  for (const [j, result] of scans.entries()) {
    const push = pair[j];
    if (result.status === 'rejected') {
      failedRead(state, push, stamp(Date.now()));
      failures.push(push.repo);
      console.error('Skipped repository read:', push.repo);
    } else {
      if (matchesRetirement(result.value)) confirmed.add(push.repo.toLowerCase());
      if (!record(state, push, result.value)) {
        unchanged++;
        continue;
      }
      if (!result.value.commit) console.log('Empty repository:', push.repo);
      updated.push(result.value);
    }
  }
  saveState();
  if ((i + pair.length) % 20 === 0) console.log(i + pair.length, 'of', batch.length);
}
const found = families();
if (!weekly) {
  const current = new Set(candidates().map((row) => row.fingerprint));
  write(
    join(ROOT, '.cache/missing-answers.json'),
    reviewed.filter((r) => !current.has(r.fingerprint)).map((r) => r.fingerprint),
    2,
  );
}
const proposal = propose(prior, saved, found, candidates(), retirements, confirmed);
const { rows, witnesses, evidence } = proposal;
const { outcomes } = countOutcomes(rows, reviewed, promotions);
if (proposal.revived.length > 0) {
  write(RETIREMENTS_PATH, proposal.retirements, 2);
  console.log('Revived families for review:', proposal.revived.join(', '));
}
if (rows.length > prior.length) {
  writeRecords(queuePath, rows.slice(prior.length), { keep: prior.length });
}
if (witnesses.length > saved.length) write(witnessesPath, witnesses, 2);
write(join(ROOT, '.cache/harvest-review.json'), evidence, 2);
console.log({
  seen: batch.length,
  changed: updated.length,
  unchanged,
  reused,
  cloned,
  failures: failures.length,
  pending: state.pending.length,
  files: updated.reduce((n, r) => n + r.files, 0),
  candidates: updated.reduce((n, r) => n + r.candidates.length, 0),
  families: rows.length,
});
for (const [status, count] of Object.entries(outcomes)) console.log(status, count);
for (const reason of new Set(updated.flatMap((row) => row.skipped.map((file) => file.reason)))) {
  console.log(
    reason,
    updated.flatMap((row) => row.skipped).filter((file) => file.reason === reason).length,
  );
}
const result = scanResult(state);
write(join(ROOT, '.cache/harvest-result.json'), {
  through: state.since,
  repositoriesSeen: Object.keys(state.seen).length,
  ...result,
  missed: state.lookups.length,
  baselineFingerprints: REVIEWED_BASELINE.length,
});
console.log('Harvest', result.outcome, 'additional locations', evidence.length);
