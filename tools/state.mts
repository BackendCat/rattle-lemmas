import { createHash } from "node:crypto";
import { join } from "node:path";
import { readJson, root } from "./paths.mts";
import type { Scan } from "./corpus.mts";
import { firstPush, stamp, type Push } from "./github.mts";

interface Pending extends Push {
  failures?: number;
  lastAttempt?: string;
  retryAfter?: string;
}

export interface State {
  licenceVersion?: number;
  since: string;
  discovered?: boolean;
  lookups: string[];
  pending: Pending[];
  seen: Record<string, Scan & { pushed: string }>;
  baseline: string[];
}

export const reviewedBaseline = readJson<string[]>(join(root, "data/harvest-baseline.json"));

export function initial(): State {
  return { licenceVersion: 1, since: firstPush, lookups: [], pending: [], seen: {}, baseline: [...reviewedBaseline] };
}

export function schedule(state: State, pushes: Push[], until: string, weekly = false) {
  const backlog = new Set(state.pending.map(row => row.repo.toLowerCase()));
  const pending = new Map<string, Pending>();
  // Pending confirmations may have the same timestamp as the cached scan.
  const newer = pushes.filter(p => p.pushed > (state.seen[p.repo.toLowerCase()]?.pushed ?? ""));
  for (const row of [...state.pending, ...newer]) {
    const key = row.repo.toLowerCase();
    if (row.pushed > (pending.get(key)?.pushed ?? "")) {
      pending.set(key, { ...pending.get(key), ...row });
    }
  }
  state.pending = [...pending.values()].sort((a, b) =>
    a.pushed === b.pushed ? (a.repo < b.repo ? -1 : 1) : a.pushed > b.pushed ? -1 : 1);
  state.since = until;
  state.discovered = true;
  const ready = state.pending.filter(row => !row.retryAfter || row.retryAfter <= until);
  if (ready.length <= 300) return ready;
  if (weekly) {
    // Resample older pushes without storing a cursor or a retry queue.
    const week = Math.floor(Date.parse(until) / (7 * 86400000));
    const sample = ready.slice(240).map(row => ({ row,
      rank: createHash("sha256").update(week + row.repo.toLowerCase()).digest("hex") }));
    return ready.slice(0, 240).concat(sample.sort((a, b) => a.rank.localeCompare(b.rank)).slice(0, 60).map(s => s.row));
  }
  const waiting = ready.filter(row => backlog.has(row.repo.toLowerCase())).reverse();
  const retries = waiting.filter(row => row.failures)
    .sort((a, b) => (a.lastAttempt ?? "").localeCompare(b.lastAttempt ?? ""));
  // Give the least recently attempted retry a turn even at steady capacity.
  // Untried reads retain priority for the other reserved places.
  const reserved = [...retries.slice(0, 1), ...waiting.filter(row => !row.failures), ...retries.slice(1)].slice(0, 30);
  return [...ready.filter(row => !reserved.includes(row)).slice(0, 300 - reserved.length), ...reserved];
}

export function failedRead(state: State, push: Push, attempted: string) {
  const row = state.pending.find(item => item.repo.toLowerCase() === push.repo.toLowerCase());
  if (!row) throw new Error("Failed read outside pending batch");
  row.lastAttempt = attempted;
  row.failures = (row.failures ?? 0) + 1;
  if (row.failures >= 3) row.retryAfter = stamp(Date.parse(attempted) + 28 * 86400000);
}

export function scanResult(state: State, now = stamp(Date.now())) {
  const pending = state.pending.length;
  return { outcome: pending || state.lookups.length || !state.discovered ? "partial" : "complete", pending,
    quarantined: state.pending.filter(row => row.retryAfter && row.retryAfter > now).length };
}

export function record(state: State, push: Push, scan: Scan) {
  const key = push.repo.toLowerCase();
  const previous = state.seen[key];
  state.pending = state.pending.filter(row => row.repo.toLowerCase() !== key);
  const changed = previous?.commit !== scan.commit;
  state.seen[key] = { ...(changed ? scan : previous), pushed: push.pushed };
  return changed;
}

// Older cache entries retain only a label. Re-read their full licence blobs
// before using them, even if a repository's HEAD has not moved.
export function upgradeState(state: State): State {
  if (state.licenceVersion === 1) return state;
  const fresh = initial();
  fresh.baseline = state.baseline;
  fresh.pending = [...state.pending, ...Object.entries(state.seen).map(([repo, scan]) => ({ repo, pushed: scan.pushed }))];
  schedule(fresh, [], state.since);
  fresh.discovered = false;
  return fresh;
}
