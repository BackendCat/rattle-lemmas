import { z } from 'zod/v4';
import { commit, date, hash, repo } from '../../cli/catalog/retirements.mts';
import { path, source } from './evidence.mts';
import { permissive } from './licence.mts';
import { checkLocations, sourceLocation } from './review.mts';
import { initial, type State, schedule } from './state.mts';

const count = z.int().nonnegative();
const pending = z
  .strictObject({
    repo,
    pushed: date,
    failures: count.optional(),
    lastAttempt: date.optional(),
    retryAfter: date.optional(),
  })
  .refine((row) => Boolean(row.retryAfter) === (row.failures ?? 0) >= 3);
const candidate = z
  .strictObject({
    fingerprint: hash,
    statement: z.string().min(1).nullable(),
    length: z.int().positive(),
    proof: hash,
    source,
  })
  .refine((row) => (row.statement !== null) === permissive.has(row.source.licence ?? ''));
const scan = z.strictObject({
  pushed: date,
  commit: commit.nullable(),
  files: count,
  candidates: z.array(candidate),
  skipped: z.array(
    z.strictObject({
      path,
      reason: z.enum(['invalid-utf8', 'binary', 'unbalanced', 'too-large', 'symlink']),
    }),
  ),
});
const schema = z.strictObject({
  licenceVersion: z.literal(1),
  since: date,
  discovered: z.boolean().optional(),
  lookups: z.array(repo.transform((name) => name.toLowerCase())).default([]),
  baseline: z.array(hash).optional(),
  pending: z.array(pending),
  seen: z.record(repo, scan),
});

export function validateState(saved: unknown): State {
  let input = saved;
  // Legacy scans contribute push times only. Never reuse their licence decisions.
  if (input && typeof input === 'object' && !('licenceVersion' in input)) {
    const old = schema
      .omit({ licenceVersion: true })
      .extend({
        seen: z.record(repo, z.object({ pushed: date })),
      })
      .parse(input);
    const fresh = initial();
    fresh.pending = old.pending;
    fresh.lookups = old.lookups;
    schedule(
      fresh,
      Object.entries(old.seen).map(([repo, { pushed }]) => ({ repo, pushed })),
      old.since,
    );
    fresh.discovered = false;
    input = fresh;
  }
  const { baseline, ...state } = schema.parse(input);
  // Older checkpoints cannot establish that fixed-list discovery finished.
  if (!Object.hasOwn(input as object, 'lookups')) state.discovered = false;
  if (Date.parse(state.since) > Date.now()) throw new Error('Future harvest cursor');
  const keys = new Set<string>();
  for (const row of state.pending) {
    const key = row.repo.toLowerCase();
    if (
      (row.lastAttempt && (!row.failures || Date.parse(row.lastAttempt) > Date.now())) ||
      Date.parse(row.pushed) > Date.now() ||
      (row.retryAfter && Date.parse(row.retryAfter) > Date.now() + 28 * 86400000) ||
      keys.has(key) ||
      row.pushed < (state.seen[key]?.pushed ?? '')
    ) {
      throw new Error('Invalid pending read');
    }
    keys.add(key);
  }
  for (const [key, row] of Object.entries(state.seen)) {
    const skipped = new Set(row.skipped.map((file) => file.path));
    const paths = new Set(row.candidates.map((c) => c.source.path));
    const locations = new Set(row.candidates.map((c) => sourceLocation(c.source)));
    if (
      Date.parse(row.pushed) > Date.now() ||
      key !== key.toLowerCase() ||
      (!row.commit && row.files) ||
      skipped.size !== row.skipped.length ||
      paths.size + skipped.size > row.files ||
      locations.size !== row.candidates.length ||
      row.candidates.some(
        ({ source }) =>
          skipped.has(source.path) ||
          source.repo.toLowerCase() !== key ||
          source.commit !== row.commit,
      )
    ) {
      throw new Error('Invalid harvest evidence');
    }
  }
  checkLocations(Object.values(state.seen).flatMap((scan) => scan.candidates));
  return state;
}
