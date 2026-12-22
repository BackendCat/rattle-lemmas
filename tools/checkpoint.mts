import { z } from "zod/v4";
import { validateRepo } from "./github.mts";
import { checkLocations, sourceLocation } from "./review.mts";
import { permissive } from "./licence.mts";
import { initial, upgradeState, type State } from "./state.mts";

const date = z.iso.datetime({ precision: 0 });
const count = z.int().nonnegative();
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const commit = z.string().regex(/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/);
const repo = z.string().transform(validateRepo);
const path = z.string().endsWith(".antt").refine(s => !s.includes("\0") &&
  !s.split("/").some(part => !part || part === "." || part === ".."));
const pending = z.strictObject({
  repo, pushed: date, failures: count.optional(), lastAttempt: date.optional(), retryAfter: date.optional(),
}).refine(row => Boolean(row.retryAfter) === ((row.failures ?? 0) >= 3));
const candidate = z.strictObject({
  fingerprint: hash, statement: z.string().min(1).nullable(), length: count, proof: hash,
  source: z.strictObject({
    repo, commit, path, line: z.int().positive(), licence: z.enum(["MIT", "Apache-2.0", "custom"]).nullable(),
  }),
}).refine(row => (row.statement !== null) === permissive.has(row.source.licence ?? ""));
const scan = z.strictObject({
  pushed: date, commit: commit.nullable(), files: count, candidates: z.array(candidate),
  skipped: z.array(z.strictObject({
    path, reason: z.enum(["invalid-utf8", "binary", "unbalanced", "too-large", "symlink"]),
  })),
});
const schema = z.strictObject({
  licenceVersion: z.literal(1), since: date, discovered: z.boolean().optional(),
  lookups: z.array(repo).default([]), baseline: z.array(hash), pending: z.array(pending), seen: z.record(repo, scan),
});

export function validateState(input: unknown): State {
  // Legacy scans contribute push times only. Never reuse their licence decisions.
  if (input && typeof input === "object" && !("licenceVersion" in input)) {
    const old = schema.omit({ licenceVersion: true }).extend({
      seen: z.record(repo, z.object({ pushed: date })),
    }).parse(input);
    const state = initial();
    state.pending = old.pending;
    state.baseline = old.baseline;
    state.since = old.since;
    delete state.licenceVersion;
    for (const [key, { pushed }] of Object.entries(old.seen)) {
      state.seen[key] = { pushed, commit: null, files: 0, candidates: [], skipped: [] };
    }
    return validateState(upgradeState(state));
  }
  const state = schema.parse(input);
  // Older checkpoints cannot establish that fixed-list discovery finished.
  if (!Object.hasOwn(input as object, "lookups")) state.discovered = false;
  if (Date.parse(state.since) > Date.now()) throw new Error("Future harvest cursor");
  const keys = new Set<string>();
  for (const row of state.pending) {
    const key = row.repo.toLowerCase();
    if ((row.lastAttempt && (!row.failures || Date.parse(row.lastAttempt) > Date.now())) ||
        Date.parse(row.pushed) > Date.now() || (row.retryAfter && Date.parse(row.retryAfter) > Date.now() + 28 * 86400000) ||
        keys.has(key) || row.pushed < (state.seen[key]?.pushed ?? "")) throw new Error("Invalid pending read");
    keys.add(key);
  }
  for (const [key, row] of Object.entries(state.seen)) {
    const skipped = new Set(row.skipped.map(file => file.path));
    const paths = new Set(row.candidates.map(c => c.source.path));
    const locations = new Set(row.candidates.map(c => sourceLocation(c.source)));
    if (Date.parse(row.pushed) > Date.now() || key !== key.toLowerCase() || (!row.commit && row.files) ||
        skipped.size !== row.skipped.length || paths.size + skipped.size > row.files ||
        locations.size !== row.candidates.length || row.candidates.some(({ source }) =>
          skipped.has(source.path) || source.repo.toLowerCase() !== key || source.commit !== row.commit)) {
      throw new Error("Invalid harvest evidence");
    }
  }
  checkLocations(Object.values(state.seen).flatMap(scan => scan.candidates));
  return state;
}
