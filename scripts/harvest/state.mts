/**
 * The harvest checkpoint: which repositories were read, which wait for a read, and which
 * of them the next batch takes.
 * @module
 */

import { join } from 'node:path';
import { sha256 } from '../../cli/catalog/fingerprint.mts';
import { ROOT } from '../../cli/paths.mts';
import type { Scan } from './corpus.mts';
import { FIRST_PUSH, type Push, repoKey, stamp } from './github.mts';

/** Scans made under another version of the licence rules are never reused. */
export const LICENCE_VERSION = 1;

/** The most repositories that one run reads. */
export const BATCH_LIMIT = 300;
const WEEKLY_SAMPLE = 60;
const BACKLOG_RESERVE = 30;

const DAY = 86400000;
export const MAX_FAILURES = 3;
export const QUARANTINE = 28 * DAY;

export interface Pending extends Push {
  failures?: number;
  lastAttempt?: string;
  retryAfter?: string;
}

export interface SeenScan extends Scan {
  pushed: string;
}

export interface State {
  licenceVersion: typeof LICENCE_VERSION;
  since: string;
  discovered?: boolean;
  lookups: string[];
  pending: Pending[];
  seen: Record<string, SeenScan>;
}

export const ScanOutcome = { PARTIAL: 'partial', COMPLETE: 'complete' } as const;
export type ScanOutcome = (typeof ScanOutcome)[keyof typeof ScanOutcome];

export interface ScanResult {
  outcome: ScanOutcome;
  pending: number;
  quarantined: number;
}

/** What a harvest leaves for the summary. */
export interface HarvestResult extends ScanResult {
  through: string;
  repositoriesSeen: number;
  missed: number;
  baselineFingerprints: number;
}

export const HARVEST_RESULT_PATH = join(ROOT, '.cache/harvest-result.json');

export function initial(): State {
  return {
    licenceVersion: LICENCE_VERSION,
    since: FIRST_PUSH,
    lookups: [],
    pending: [],
    seen: {},
  };
}

/** Adds the pushes to the pending reads, moves the cursor, and returns the next batch. */
export function schedule(state: State, pushes: Push[], until: string, weekly = false): Pending[] {
  const backlog = new Set(state.pending.map((read) => repoKey(read.repo)));

  state.pending = mergePending(state, pushes).sort(newestFirst);
  state.since = until;

  const ready = state.pending.filter((read) => !read.retryAfter || read.retryAfter <= until);
  if (ready.length <= BATCH_LIMIT) return ready;
  return weekly ? weeklySample(ready, until) : withBacklogTurns(ready, backlog);
}

function mergePending(state: State, pushes: Push[]): Pending[] {
  // Pending confirmations may have the same timestamp as the cached scan.
  const newer = pushes.filter(
    ({ repo, pushed }) => pushed > (state.seen[repoKey(repo)]?.pushed ?? ''),
  );

  const merged = new Map<string, Pending>();
  for (const read of [...state.pending, ...newer]) {
    const key = repoKey(read.repo);
    const earlier = merged.get(key);
    if (read.pushed > (earlier?.pushed ?? '')) {
      merged.set(key, { ...earlier, ...read });
    }
  }

  return [...merged.values()];
}

function newestFirst(a: Pending, b: Pending) {
  if (a.pushed !== b.pushed) return a.pushed > b.pushed ? -1 : 1;
  return a.repo < b.repo ? -1 : 1;
}

/** Resample older pushes without storing a cursor or a retry queue. */
function weeklySample(ready: Pending[], until: string) {
  const week = Math.floor(Date.parse(until) / (7 * DAY));
  const newest = ready.slice(0, BATCH_LIMIT - WEEKLY_SAMPLE);
  const older = ready.slice(BATCH_LIMIT - WEEKLY_SAMPLE);

  older.sort((a, b) => weeklyRank(a, week).localeCompare(weeklyRank(b, week)));
  return [...newest, ...older.slice(0, WEEKLY_SAMPLE)];
}

function weeklyRank(read: Pending, week: number) {
  return sha256(week + repoKey(read.repo));
}

/**
 * Give the least recently attempted retry a turn even at steady capacity.
 * Untried reads retain priority for the other reserved places.
 */
function withBacklogTurns(ready: Pending[], backlog: Set<string>) {
  const waiting = ready.filter((read) => backlog.has(repoKey(read.repo))).reverse();
  const untried = waiting.filter((read) => !read.failures);
  const retries = waiting
    .filter((read) => read.failures)
    .sort((a, b) => (a.lastAttempt ?? '').localeCompare(b.lastAttempt ?? ''));
  const turns = [...retries.slice(0, 1), ...untried, ...retries.slice(1)];

  const reserved = turns.slice(0, BACKLOG_RESERVE);
  const others = ready.filter((read) => !reserved.includes(read));
  return [...others.slice(0, BATCH_LIMIT - reserved.length), ...reserved];
}

export function failedRead(state: State, push: Push, attempted: string) {
  const read = state.pending.find((pending) => repoKey(pending.repo) === repoKey(push.repo));
  if (!read) throw new Error('Failed read outside pending batch');

  read.lastAttempt = attempted;
  read.failures = (read.failures ?? 0) + 1;
  if (read.failures >= MAX_FAILURES) {
    read.retryAfter = stamp(Date.parse(attempted) + QUARANTINE);
  }
}

/** Stores a finished read and returns whether the head moved since the previous one. */
export function record(state: State, push: Push, scan: Scan): boolean {
  const key = repoKey(push.repo);
  const previous = state.seen[key];
  const moved = previous?.commit !== scan.commit;
  const kept = moved ? scan : previous;

  state.pending = state.pending.filter((read) => repoKey(read.repo) !== key);
  state.seen[key] = { ...kept, pushed: push.pushed };
  return moved;
}

export function isComplete(state: State): boolean {
  return state.discovered === true && state.lookups.length === 0 && state.pending.length === 0;
}

export function scanResult(state: State, now = stamp(Date.now())): ScanResult {
  return {
    outcome: isComplete(state) ? ScanOutcome.COMPLETE : ScanOutcome.PARTIAL,
    pending: state.pending.length,
    quarantined: state.pending.filter((read) => read.retryAfter && read.retryAfter > now).length,
  };
}
