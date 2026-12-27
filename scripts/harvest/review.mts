/**
 * The review queue on disk, and the rules that keep its evidence consistent when a scan
 * adds to it.
 * @module
 */

import { join } from 'node:path';
import type { Source } from '../../cli/catalog/card.mts';
import { records } from '../../cli/catalog/jsonl.mts';
import {
  hashSchema,
  RETIREMENTS_PATH,
  type Retirement,
  validateRepo,
} from '../../cli/catalog/retirements.mts';
import { ROOT, readJson } from '../../cli/paths.mts';
import type { Candidate, Queued } from './candidates.mts';
import { pastRetirementsSchema } from './evidence.mts';
import { repoKey } from './github.mts';
import { isPermissive } from './licence.mts';
import { isComplete, type State } from './state.mts';

/** Paths below the package root, as Git names the files. */
export const QUEUE_FILE = 'data/harvest/queue.jsonl';
export const PROOFS_FILE = 'data/harvest/queue-proofs.jsonl';
export const WITNESSES_FILE = 'data/harvest/witnesses.json';

export const QUEUE_PATH = join(ROOT, QUEUE_FILE);
export const EVIDENCE_PATH = join(ROOT, '.cache/harvest-review.json');

export type Witness = Pick<Candidate, 'fingerprint' | 'source' | 'proof'>;

interface QueueProofs {
  fingerprint: string;
  proofs: string[];
}

/** One location for a reviewer to check, written to `EVIDENCE_PATH`. */
export interface QueueEvidence {
  fingerprint: string;
  source: Source;
  proofSha256: string;
  normalizedLength: number;
}

/** What the data files record before a scan. */
export interface Recorded {
  queue: Queued[];
  savedWitnesses: Witness[];
  retirements?: Retirement[];
}

/** What a scan found. */
export interface Observed {
  repeated: Queued[];
  candidates: Candidate[];

  /** Repositories, by key, whose retired proofs this run has read again. */
  confirmed?: Set<string>;
}

export interface Proposal {
  rows: Queued[];
  witnesses: Witness[];
  evidence: QueueEvidence[];
  retirements: Retirement[];
  revived: string[];
}

export function readRetirements(): Retirement[] {
  return pastRetirementsSchema.parse(readJson(RETIREMENTS_PATH));
}

/** Fingerprints reviewed before the queue existed. */
export function readBaseline(): string[] {
  return hashSchema.array().parse(readJson(join(ROOT, 'data/harvest/baseline.json')));
}

export function readWitnesses(): Witness[] {
  return readJson(join(ROOT, WITNESSES_FILE));
}

export function reviewedAnswers(): Queued[] {
  return records(join(ROOT, 'data/review/answers.jsonl'), { unique: 'fingerprint' });
}

export function readQueue(): Queued[] {
  const queue = records<Queued>(QUEUE_PATH, { unique: 'fingerprint' });
  const external = readExternalProofs();

  const needed = new Set(
    queue.filter((row) => row.proofs === undefined).map((row) => row.fingerprint),
  );
  for (const fingerprint of external.keys()) {
    if (!needed.has(fingerprint)) {
      throw new Error(`Unexpected queue-proofs.jsonl entry ${fingerprint}`);
    }
  }

  for (const { fingerprint, proofs, witnesses, owners, source, statement } of queue) {
    const digests = proofs ?? external.get(fingerprint);
    if (
      !isDigest(fingerprint) ||
      !Array.isArray(witnesses) ||
      !Array.isArray(digests) ||
      digests.length !== witnesses.length + 1 ||
      !digests.every(isDigest)
    ) {
      throw new Error(`Invalid queue proof digests for ${fingerprint}`);
    }

    // Extra witnesses cannot qualify an immutable row retroactively.
    const authors = [source, ...witnesses].map(
      ({ repo }) => repoKey(validateRepo(repo)).split('/')[0],
    );
    if (
      owners < 2 ||
      owners !== new Set(authors).size ||
      new Set(digests).size < 2 ||
      (statement !== null &&
        (typeof statement !== 'string' || !statement.trim() || !isPermissive(source.licence)))
    ) {
      throw new Error(`Invalid queue evidence for ${fingerprint}`);
    }
  }

  const known = new Set(queue.map((row) => row.fingerprint));
  for (const { fingerprint } of readWitnesses()) {
    if (!known.has(fingerprint)) throw new Error(`Unknown witness family ${fingerprint}`);
  }
  return queue;
}

function readExternalProofs() {
  const entries = records<QueueProofs>(join(ROOT, PROOFS_FILE), { unique: 'fingerprint' });
  return new Map(entries.map((entry) => [entry.fingerprint, entry.proofs]));
}

function isDigest(digest: unknown) {
  return hashSchema.safeParse(digest).success;
}

export function sourceLocation(source: Source): string {
  return JSON.stringify([repoKey(source.repo), source.commit, source.path, source.line]);
}

/**
 * Commits and line numbers locate a particular observation. The same proof
 * can move in the file or survive a push without becoming a new witness.
 */
export function witnessKey({ fingerprint, source, proof }: Witness): string {
  return JSON.stringify([fingerprint, repoKey(source.repo), source.path, proof]);
}

export function queueWitnesses({ fingerprint, source, witnesses, proofs }: Queued): Witness[] {
  const digests = proofs ?? originalProofs().get(fingerprint);
  if (!Array.isArray(digests) || digests.length !== witnesses.length + 1) {
    throw new Error(`Missing queue proof digests for ${fingerprint}`);
  }

  const locations = [source, ...witnesses];
  return locations.map((location, index) => ({
    fingerprint,
    source: location,
    proof: digests[index],
  }));
}

/** Original queue rows are immutable and predate stored proof digests. */
let externalProofs: Map<string, string[]> | undefined;
function originalProofs() {
  externalProofs ??= readExternalProofs();
  return externalProofs;
}

/**
 * Queue rows are immutable snapshots. Additional locations never carry text
 * or change the owner count used to check a snapshot or reviewed answer.
 */
export function propose(
  { queue, savedWitnesses, retirements = [] }: Recorded,
  { repeated, candidates, confirmed = new Set() }: Observed,
): Proposal {
  const recordedKeys = checkLocations(candidates, queue, savedWitnesses);
  const retiredFamilies = new Set(retirements.map((entry) => entry.fingerprint));
  const queuedFamilies = new Set(queue.map((row) => row.fingerprint));

  const newFamilies = repeated.filter((family) => !queuedFamilies.has(family.fingerprint));
  const newLocations = new Set(
    newFamilies.flatMap((family) => [family.source, ...family.witnesses].map(sourceLocation)),
  );

  const revived = new Set<string>();
  const witnesses: Witness[] = [];
  const evidence: QueueEvidence[] = [];
  const handledKeys = new Set<string>();
  for (const { fingerprint, source, proof, length } of candidates) {
    const key = witnessKey({ fingerprint, source, proof });
    const isQueued = queuedFamilies.has(fingerprint);
    const isRetired = retiredFamilies.has(fingerprint);
    const isRecorded = recordedKeys.has(key);

    if (handledKeys.has(key)) continue;
    if (!isQueued && !newLocations.has(sourceLocation(source))) continue;
    handledKeys.add(key);
    if (isRetired && !confirmed.has(repoKey(source.repo))) continue;
    if (!isRetired && isRecorded) continue;

    // A single witness, even at the original location, lifts retirement.
    if (isRetired) {
      revived.add(fingerprint);
    }
    if (isQueued && !isRecorded) {
      witnesses.push({ fingerprint, source, proof });
    }
    evidence.push({ fingerprint, source, proofSha256: proof, normalizedLength: length });
  }

  return {
    rows: queue.concat(newFamilies),
    witnesses: savedWitnesses.concat(witnesses),
    evidence,
    retirements: retirements.filter((entry) => !revived.has(entry.fingerprint)),
    revived: [...revived],
  };
}

/**
 * Refuses evidence that disagrees about one location, and returns the keys of all witnesses
 * already on record.
 */
export function checkLocations(
  candidates: Candidate[],
  queue: Queued[] = [],
  savedWitnesses: Witness[] = [],
): Set<string> {
  const locations = new Map<string, Witness | Candidate>();
  const recordedKeys = new Set<string>();
  for (const witness of queue.flatMap(queueWitnesses)) {
    rememberLocation(locations, witness);
    recordedKeys.add(witnessKey(witness));
  }
  for (const witness of savedWitnesses) {
    rememberLocation(locations, witness);
    const key = witnessKey(witness);
    if (recordedKeys.has(key)) throw new Error('Duplicate harvest witness');
    recordedKeys.add(key);
  }
  for (const candidate of candidates) {
    rememberLocation(locations, candidate);
  }

  return recordedKeys;
}

/** Forks can supply separate attribution, but the bytes at a Git location are fixed. */
function rememberLocation(
  locations: Map<string, Witness | Candidate>,
  observed: Witness | Candidate,
) {
  if (!isDigest(observed.proof)) throw new Error('Invalid proof digest');

  const { commit, path, line } = observed.source;
  const key = JSON.stringify([commit, path, line]);
  const earlier = locations.get(key);
  if (earlier && !isSameProof(earlier, observed)) {
    throw new Error(`Conflicting harvest evidence at ${key}`);
  }
  locations.set(key, observed);
}

function isSameProof(a: Witness | Candidate, b: Witness | Candidate) {
  if (a.fingerprint !== b.fingerprint || a.proof !== b.proof) return false;
  // Only a scan knows the length. Stored witnesses leave it out.
  return !('length' in a && 'length' in b) || a.length === b.length;
}

export function witnessSources(row: Queued, savedWitnesses: Witness[]): Source[] {
  const saved = savedWitnesses.filter((witness) => witness.fingerprint === row.fingerprint);
  return [row.source, ...row.witnesses, ...saved.map((witness) => witness.source)];
}

export function checkRetirementHeads(
  { fingerprint, scan, extractionChange }: Retirement,
  queue: Queued[],
  savedWitnesses: Witness[],
) {
  const retired = queue.find((row) => row.fingerprint === fingerprint);
  if (!retired) throw new Error(`Unknown retired family ${fingerprint}`);

  const sources = witnessSources(retired, savedWitnesses);
  if (!sources.every((source) => Object.hasOwn(scan.heads, repoKey(source.repo)))) {
    throw new Error(`Missing retirement witness heads for ${fingerprint}`);
  }
  if (extractionChange) {
    return;
  }

  // A fork at the same commit also contains the recorded files.
  const revisions = new Set(sources.map((source) => source.commit));
  for (const [repo, head] of Object.entries(scan.heads)) {
    if (head && revisions.has(head)) {
      const where = `witness revision ${repo}@${head} for ${fingerprint}`;
      throw new Error(`Retirement at ${where} requires a documented extraction change`);
    }
  }
}

export function requireComplete(
  state: State,
  row: Queued,
  savedWitnesses: Witness[],
): Retirement['scan'] {
  const sources = witnessSources(row, savedWitnesses);
  if (!isComplete(state) || !sources.every((source) => wasRead(state, source))) {
    throw new Error('A complete scan including all witnesses is required');
  }

  const repos = sources.map((source) => repoKey(source.repo));
  return {
    through: state.since,
    repositoriesSeen: Object.keys(state.seen).length,
    heads: Object.fromEntries(repos.map((repo) => [repo, state.seen[repo].commit])),
  };
}

function wasRead(state: State, { repo, path }: Source) {
  const scan = state.seen[repoKey(repo)];
  return scan !== undefined && !scan.skipped.some((file) => file.path === path);
}
