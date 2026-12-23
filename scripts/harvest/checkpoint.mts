/**
 * Validates the local harvest checkpoint before a run relies on it.
 * @module
 */

import { z } from 'zod/v4';
import {
  commitSchema,
  dateSchema,
  hashSchema,
  repoSchema,
} from '../../cli/catalog/retirements.mts';
import { SkipReason } from './candidates.mts';
import { pathSchema, sourceSchema } from './evidence.mts';
import { repoKey } from './github.mts';
import { isPermissive } from './licence.mts';
import { checkLocations, sourceLocation } from './review.mts';
import {
  initial,
  LICENCE_VERSION,
  MAX_FAILURES,
  QUARANTINE,
  type SeenScan,
  type State,
  schedule,
} from './state.mts';

const countSchema = z.int().nonnegative();
const pendingSchema = z
  .strictObject({
    repo: repoSchema,
    pushed: dateSchema,
    failures: countSchema.optional(),
    lastAttempt: dateSchema.optional(),
    retryAfter: dateSchema.optional(),
  })
  // A repository waits in quarantine exactly when it has failed often enough.
  .refine((read) => (read.retryAfter !== undefined) === (read.failures ?? 0) >= MAX_FAILURES);

const candidateSchema = z
  .strictObject({
    fingerprint: hashSchema,
    statement: z.string().min(1).nullable(),
    length: z.int().positive(),
    proof: hashSchema,
    source: sourceSchema,
  })
  // The text is kept exactly when the licence permits copying it.
  .refine(({ statement, source }) => (statement !== null) === isPermissive(source.licence));

const skippedFileSchema = z.strictObject({ path: pathSchema, reason: z.enum(SkipReason) });
const scanSchema = z.strictObject({
  pushed: dateSchema,
  commit: commitSchema.nullable(),
  files: countSchema,
  candidates: z.array(candidateSchema),
  skipped: z.array(skippedFileSchema),
});

const stateSchema = z.strictObject({
  licenceVersion: z.literal(LICENCE_VERSION),
  since: dateSchema,
  discovered: z.boolean().optional(),
  lookups: z.array(repoSchema.transform(repoKey)).default([]),
  baseline: z.array(hashSchema).optional(),
  pending: z.array(pendingSchema),
  seen: z.record(repoSchema, scanSchema),
});
const legacySchema = stateSchema
  .omit({ licenceVersion: true })
  .extend({ seen: z.record(repoSchema, z.object({ pushed: dateSchema })) });

export function validateState(saved: unknown): State {
  const input = isLegacy(saved) ? upgradeLegacy(saved) : saved;

  // Older checkpoints carry the baseline that data/harvest/baseline.json now owns.
  const { baseline, ...state } = stateSchema.parse(input);
  // They also cannot establish that fixed-list discovery finished.
  if (!Object.hasOwn(input as object, 'lookups')) {
    state.discovered = false;
  }

  const now = Date.now();
  if (Date.parse(state.since) > now) throw new Error('Future harvest cursor');
  checkPending(state, now);
  for (const [key, scan] of Object.entries(state.seen)) {
    checkScan(key, scan, now);
  }
  checkLocations(Object.values(state.seen).flatMap((scan) => scan.candidates));

  return state;
}

function isLegacy(saved: unknown) {
  return typeof saved === 'object' && saved !== null && !('licenceVersion' in saved);
}

/** Legacy scans contribute push times only. Never reuse their licence decisions. */
function upgradeLegacy(saved: unknown): State {
  const { pending, lookups, seen, since } = legacySchema.parse(saved);
  const pushes = Object.entries(seen).map(([repo, { pushed }]) => ({ repo, pushed }));

  const state = { ...initial(), discovered: false, pending, lookups };
  schedule(state, pushes, since);
  return state;
}

function checkPending(state: State, now: number) {
  const keys = new Set<string>();
  for (const { repo, pushed, failures, lastAttempt, retryAfter } of state.pending) {
    const key = repoKey(repo);
    if (
      Date.parse(pushed) > now ||
      (lastAttempt && (!failures || Date.parse(lastAttempt) > now)) ||
      (retryAfter && Date.parse(retryAfter) > now + QUARANTINE) ||
      keys.has(key) ||
      pushed < (state.seen[key]?.pushed ?? '')
    ) {
      throw new Error('Invalid pending read');
    }
    keys.add(key);
  }
}

function checkScan(
  key: string,
  { pushed, commit, files, skipped, candidates }: SeenScan,
  now: number,
) {
  const skippedPaths = new Set(skipped.map((file) => file.path));
  const paths = new Set(candidates.map((candidate) => candidate.source.path));
  const locations = new Set(candidates.map((candidate) => sourceLocation(candidate.source)));
  if (
    Date.parse(pushed) > now ||
    key !== repoKey(key) ||
    (!commit && files > 0) ||
    skippedPaths.size !== skipped.length ||
    paths.size + skippedPaths.size > files ||
    locations.size !== candidates.length ||
    candidates.some(
      ({ source }) =>
        skippedPaths.has(source.path) || repoKey(source.repo) !== key || source.commit !== commit,
    )
  ) {
    throw new Error('Invalid harvest evidence');
  }
}
