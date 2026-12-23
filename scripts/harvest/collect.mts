/**
 * Harvests repeated proofs from public Rattle repositories into the review queue.
 *
 * Without a mode it finds the repositories pushed to since the last run, reads up to 300 of
 * them and adds new families to `data/harvest/queue.jsonl` and new locations of known families to
 * `data/harvest/witnesses.json`. A returning proof lifts its entry in
 * `data/harvest/retirements.json`. The other modes work offline, on the last scan.
 *
 * Flags:
 * - `--weekly` starts from nothing and leaves the local checkpoint alone.
 * - `--retry <owner/repo>` reads only this pending repository. It can be repeated.
 * - `--landscape <directory>` reuses the clones of an earlier landscape survey.
 * - `--seed <directory>` starts the checkpoint from the clones of an earlier sample.
 * - `--review-update <fingerprint>` replaces an uncommitted queue row by the current family.
 * - `--review-retire <fingerprint>` records that a complete scan has no witness of a family.
 * - `--extraction-change <text>` says which change of the scanner explains the retirement.
 *
 * Keeps the checkpoint in `.cache/harvest.json` and leaves its evidence and counts beside it.
 * GitHub requests need `GITHUB_TOKEN`. A repository that cannot be read is reported and stays
 * pending. Exits with 1 on a failed search, an invalid input or inconsistent evidence.
 *
 * @example
 * npm run harvest -- --weekly
 * @module
 */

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
import { addedItems, addedRecords, GIT_OUTPUT_LIMIT } from './append-only.mts';
import { group } from './candidates.mts';
import { validateState } from './checkpoint.mts';
import { cloneAndScan, type Scan, scanTree } from './corpus.mts';
import { discover, github, type Push, repoKey, stamp } from './github.mts';
import { countOutcomes } from './outcomes.mts';
import {
  checkLocations,
  checkRetirementHeads,
  EVIDENCE_PATH,
  type Proposal,
  propose,
  QUEUE_FILE,
  QUEUE_PATH,
  queueWitnesses,
  readBaseline,
  readQueue,
  readRetirements,
  readWitnesses,
  requireComplete,
  reviewedAnswers,
  WITNESSES_FILE,
  type Witness,
  witnessKey,
} from './review.mts';
import { readPromoted } from './reviewed-families.mts';
import {
  BATCH_LIMIT,
  failedRead,
  HARVEST_RESULT_PATH,
  type HarvestResult,
  initial,
  record,
  scanResult,
  schedule,
} from './state.mts';

interface SeedHead extends Push {
  rev: string;
}

interface LandscapePush {
  fullName: string;
  pushedAt: string;
}

interface LandscapeClone {
  directory: string;
  pushed: string;
  commit: string;
}

interface Reads {
  changed: Scan[];

  /** Repositories, by key, that still hold a retired proof. */
  confirmed: Set<string>;
  failed: number;
  unchanged: number;
  reused: number;
  cloned: number;
}

const CONCURRENT_READS = 2;
const PROGRESS_EVERY = 20;
const CHECKPOINT_PATH = join(ROOT, '.cache/harvest.json');

const baseline = readBaseline();
const { values: flags } = parseArgs({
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
const weekly = flags.weekly ?? false;
const retire = flags['review-retire'];
const update = flags['review-update'];
const extractionChange = flags['extraction-change'];
if (extractionChange !== undefined && !retire) {
  throw new Error('--extraction-change requires retirement');
}
const modes = Object.keys(flags).filter((flag) => flag !== 'extraction-change');
if (weekly && modes.length > 1) throw new Error('Weekly discovery takes no local inputs');

const useCheckpoint = !weekly && existsSync(CHECKPOINT_PATH);
const state = useCheckpoint ? validateState(readJson(CHECKPOINT_PATH)) : initial();
const cards = readAllCards();
const queue = readQueue();
const savedWitnesses = readWitnesses();
const retirements = readRetirements();
const retired = new Set(retirements.map((entry) => entry.fingerprint));
const pinnedBlobs = readPinnedBlobs();
const reviewed = reviewedAnswers();
const promotions = readPromoted();

if (retire !== undefined) {
  retireFamily(retire);
} else if (update !== undefined) {
  replaceQueueRow(update);
} else if (flags.seed) {
  seedFrom(flags.seed);
} else {
  await harvestPushes();
}

function readPinnedBlobs() {
  verifyCheckout();
  const listing = execFileSync('git', ['ls-tree', '-rz', UPSTREAM], {
    cwd: CHECKOUT,
    encoding: 'utf8',
    maxBuffer: GIT_OUTPUT_LIMIT,
  });
  const sources = listing.split('\0').filter((line) => line.endsWith('.antt'));
  // A line is "<mode> blob <id>\t<path>", and the id starts at column 12.
  return new Set(sources.map((line) => line.slice(12, line.indexOf('\t'))));
}

function retireFamily(fingerprint: string) {
  const row = reviewedRow(fingerprint);
  if (isPromoted(fingerprint)) {
    throw new Error('Retiring a checked declaration needs a separate review');
  }
  if (retired.has(fingerprint)) throw new Error('Family already retired');

  checkLocations(seenCandidates(), queue, savedWitnesses);
  const completeScan = requireComplete(state, row, savedWitnesses);
  if (seenCandidates().some((candidate) => candidate.fingerprint === fingerprint)) {
    throw new Error('Family still present');
  }

  const entry = retirementSchema.parse({
    fingerprint,
    date: stamp(Date.now()),
    reason: 'no witnesses found in a complete scan',
    scan: completeScan,
    extractionChange,
  });
  checkRetirementHeads(entry, queue, savedWitnesses);
  replaceJson(RETIREMENTS_PATH, [...retirements, entry], 2);
}

function replaceQueueRow(fingerprint: string) {
  const row = reviewedRow(fingerprint);
  if (retired.has(fingerprint)) throw new Error('Family already retired');
  requireComplete(state, row, savedWitnesses);

  const rowIndex = queue.indexOf(row);
  if (rowIndex < queue.length - addedRecords(QUEUE_FILE)) {
    throw new Error('Cannot replace a committed queue row');
  }

  const rescanned = repeatedFamilies().find((family) => family.fingerprint === fingerprint);
  const isReviewed = reviewed.some((answer) => answer.fingerprint === fingerprint);
  if (!rescanned || isReviewed || isPromoted(fingerprint)) {
    throw new Error('Expected an unreviewed live family');
  }

  // Earlier batches may already have saved some of the full scan's witnesses.
  const included = new Set(queueWitnesses(rescanned).map(witnessKey));
  const displaced = queueWitnesses(row).filter((witness) => !included.has(witnessKey(witness)));
  const { added: uncommitted } = addedItems(WITNESSES_FILE);
  const settled = withoutReplay(displaced, uncommitted);
  checkLocations(seenCandidates(), queue, settled);

  const committed = savedWitnesses.length - uncommitted;
  const isSuperseded = (witness: Witness) => included.has(witnessKey(witness));
  if (settled.slice(0, committed).some(isSuperseded)) {
    throw new Error('Cannot replace a committed harvest witness');
  }
  const retained = settled.filter((witness) => !isSuperseded(witness));

  const rows = queue.with(rowIndex, rescanned);
  const witnesses = [...retained, ...displaced];
  checkLocations([], rows, witnesses);
  if (retained.length !== savedWitnesses.length || displaced.length > 0) {
    writeWitnesses(witnesses);
  }
  writeRecords(QUEUE_PATH, rows.slice(rowIndex), { keep: rowIndex });
}

// A failed queue write leaves exactly the displaced witnesses at the end of the extras.
// Replay only that uncommitted suffix, including the original source locations.
function withoutReplay(displaced: Witness[], uncommitted: number) {
  const count = displaced.length;
  if (count === 0 || count > uncommitted) return savedWitnesses;

  const isReplay = isDeepStrictEqual(savedWitnesses.slice(-count), displaced);
  return isReplay ? savedWitnesses.slice(0, -count) : savedWitnesses;
}

function reviewedRow(fingerprint: string) {
  const row = queue.find((queued) => queued.fingerprint === fingerprint);
  if (modes.length > 1 || !row) throw new Error('Review one exact queue fingerprint');
  return row;
}

function isPromoted(fingerprint: string) {
  return promotions.some((promotion) => promotion.fingerprint === fingerprint);
}

// Import the previous sample from its local Git objects, without a GitHub request.
function seedFrom(directory: string) {
  prepareCache();
  if (existsSync(CHECKPOINT_PATH)) throw new Error('Cannot seed an existing harvest');

  const sample = readJson<SeedHead[]>(join(directory, 'sample.json'));
  for (const head of sample) {
    const clone = cloneDirectory(directory, validateRepo(head.repo));
    record(state, head, scanTree(clone, head.repo, head.rev, pinnedBlobs));
  }
  saveState();

  const repeated = repeatedFamilies().length;
  console.log('Seeded', sample.length, 'heads and', repeated, 'repeated fingerprints');
}

async function harvestPushes() {
  prepareCache();
  const landscape = flags.landscape
    ? readLandscape(flags.landscape)
    : new Map<string, LandscapeClone>();
  const batch = await nextBatch();
  const reads = await readBatch(batch, landscape);

  const candidates = seenCandidates();
  const repeated = repeatedFamilies();
  if (!weekly) writeMissingAnswers();
  const proposal = propose(
    { queue, savedWitnesses, retirements },
    { repeated, candidates, confirmed: reads.confirmed },
  );
  const { outcomes } = countOutcomes(proposal.rows, reviewed, promotions);
  writeProposal(proposal);

  console.log({
    seen: batch.length,
    changed: reads.changed.length,
    unchanged: reads.unchanged,
    reused: reads.reused,
    cloned: reads.cloned,
    failures: reads.failed,
    pending: state.pending.length,
    files: reads.changed.reduce((total, scan) => total + scan.files, 0),
    candidates: reads.changed.reduce((total, scan) => total + scan.candidates.length, 0),
    families: proposal.rows.length,
  });
  for (const [status, count] of Object.entries(outcomes)) console.log(status, count);
  printSkipped(reads.changed);

  const result = scanResult(state);
  const harvest: HarvestResult = {
    through: state.since,
    repositoriesSeen: Object.keys(state.seen).length,
    ...result,
    missed: state.lookups.length,
    baselineFingerprints: baseline.length,
  };
  replaceJson(HARVEST_RESULT_PATH, harvest);
  console.log('Harvest', result.outcome, 'additional locations', proposal.evidence.length);
}

function readLandscape(directory: string) {
  const pushes = readJson<LandscapePush[]>(join(directory, 'clones/.landscape-search.json'));
  const pushTimes = new Map(pushes.map((push) => [push.fullName, push.pushedAt]));
  const survey = readFileSync(join(directory, 'landscape.md'), 'utf8');
  const treeLink = /github\.com\/([\w.-]+\/[\w.-]+)\/tree\/([a-f0-9]{64}|[a-f0-9]{40})/g;

  const clones = new Map<string, LandscapeClone>();
  for (const [, repo, commit] of survey.matchAll(treeLink)) {
    const pushed = pushTimes.get(repo);
    if (pushed) clones.set(repo, { directory: cloneDirectory(directory, repo), pushed, commit });
  }
  return clones;
}

function cloneDirectory(directory: string, repo: string) {
  return join(directory, 'clones', repo.replace('/', '__'));
}

async function nextBatch(): Promise<Push[]> {
  if (flags.retry) return pendingReads(flags.retry);

  const until = stamp(Date.now());
  const { pushes, missed } = await discover(state.since, until, knownRepos(), state.lookups);
  state.lookups = missed;

  // A checkout can acquire a retirement while retaining a pre-retirement scan.
  // Request confirmation even without a new push. Keep existing retry state.
  for (const scan of Object.values(state.seen)) {
    const returning = retiredCandidate(scan);
    if (returning) state.pending.push({ repo: returning.source.repo, pushed: scan.pushed });
  }

  const batch = schedule(state, pushes, until, weekly);
  if (missed.length > 0) state.discovered = false;
  saveState();
  console.log(`Discovered ${pushes.length} repos through ${until} missed lookups ${missed.length}`);
  return batch;
}

function pendingReads(repos: string[]) {
  const pending = state.pending.filter((read) => repos.includes(read.repo));
  if (pending.length !== repos.length || pending.length > BATCH_LIMIT) {
    throw new Error('Expected pending repos');
  }
  return pending;
}

function knownRepos() {
  const sources = [
    ...queue.flatMap((row) => [row.source, ...row.witnesses]),
    ...savedWitnesses.map((witness) => witness.source),
  ];
  const recorded = sources.map((source) => repoKey(source.repo));
  return new Set([...Object.keys(state.seen), ...state.lookups, ...recorded]);
}

async function readBatch(batch: Push[], landscape: Map<string, LandscapeClone>): Promise<Reads> {
  const reads: Reads = {
    changed: [],
    confirmed: new Set(),
    failed: 0,
    unchanged: 0,
    reused: 0,
    cloned: 0,
  };
  for (let start = 0; start < batch.length; start += CONCURRENT_READS) {
    const pushes = batch.slice(start, start + CONCURRENT_READS);
    const outcomes = await Promise.allSettled(
      pushes.map((push) => readRepository(push, landscape.get(push.repo), reads)),
    );
    for (const [index, outcome] of outcomes.entries()) {
      if (outcome.status === 'rejected') {
        keepPending(pushes[index], reads);
      } else {
        recordScan(pushes[index], outcome.value, reads);
      }
    }
    saveState();

    const done = start + pushes.length;
    if (done % PROGRESS_EVERY === 0) console.log(done, 'of', batch.length);
  }
  return reads;
}

async function readRepository(
  { repo, pushed }: Push,
  clone: LandscapeClone | undefined,
  reads: Reads,
): Promise<Scan> {
  let previous: Scan | undefined = state.seen[repoKey(repo)];
  if (clone?.pushed === pushed) {
    reads.reused++;
    previous = scanTree(clone.directory, repo, clone.commit, pinnedBlobs);
    if (!retiredCandidate(previous)) return previous;
  }

  if (previous?.commit) {
    const path = `repos/${validateRepo(repo)}/commits/HEAD`;
    const response = await github(path, 'application/vnd.github.sha');
    const head = await response.text();
    if (head.trim() === previous.commit) return previous;
  }

  reads.cloned++;
  return cloneAndScan(repo, pinnedBlobs);
}

function keepPending(push: Push, reads: Reads) {
  failedRead(state, push, stamp(Date.now()));
  reads.failed++;
  console.error('Skipped repository read:', push.repo);
}

function recordScan(push: Push, scan: Scan, reads: Reads) {
  if (retiredCandidate(scan)) reads.confirmed.add(repoKey(push.repo));

  const moved = record(state, push, scan);
  if (!moved) {
    reads.unchanged++;
    return;
  }
  if (!scan.commit) console.log('Empty repository:', push.repo);
  reads.changed.push(scan);
}

function retiredCandidate(scan: Scan) {
  return scan.candidates.find((candidate) => retired.has(candidate.fingerprint));
}

function seenCandidates() {
  return Object.values(state.seen).flatMap((scan) => scan.candidates);
}

function repeatedFamilies() {
  return group(seenCandidates(), cards, new Set(baseline));
}

function writeMissingAnswers() {
  const live = new Set(seenCandidates().map((candidate) => candidate.fingerprint));
  const missing = reviewed.map((row) => row.fingerprint).filter((answer) => !live.has(answer));
  replaceJson(join(ROOT, '.cache/missing-answers.json'), missing, 2);
}

function writeProposal(proposal: Proposal) {
  if (proposal.revived.length > 0) {
    replaceJson(RETIREMENTS_PATH, proposal.retirements, 2);
    console.log('Revived families for review:', proposal.revived.join(', '));
  }
  if (proposal.rows.length > queue.length) {
    writeRecords(QUEUE_PATH, proposal.rows.slice(queue.length), { keep: queue.length });
  }
  if (proposal.witnesses.length > savedWitnesses.length) writeWitnesses(proposal.witnesses);
  replaceJson(EVIDENCE_PATH, proposal.evidence, 2);
}

function printSkipped(scans: Scan[]) {
  const skipped = scans.flatMap((scan) => scan.skipped);
  for (const reason of new Set(skipped.map((file) => file.reason))) {
    console.log(reason, skipped.filter((file) => file.reason === reason).length);
  }
}

function prepareCache() {
  mkdirSync(join(ROOT, '.cache'), { recursive: true });
}

function saveState() {
  if (!weekly) replaceJson(CHECKPOINT_PATH, validateState(state));
}

function writeWitnesses(witnesses: Witness[]) {
  replaceJson(join(ROOT, WITNESSES_FILE), witnesses, 2);
}

/** Replaces a file in one step, so that an interrupted run leaves the old one. */
function replaceJson(path: string, content: unknown, indent?: number) {
  const temporary = `${path}.${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify(content, null, indent)}\n`);
  renameSync(temporary, path);
}
