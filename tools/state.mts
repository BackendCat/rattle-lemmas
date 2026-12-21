import type { Scan } from "./corpus.mts";
import type { Push } from "./github.mts";

export interface State {
  licenceVersion?: number;
  since: string;
  discovered?: boolean;
  pending: Push[];
  seen: Record<string, Scan & { pushed: string }>;
  baseline: string[];
}

export function initial(): State {
  return { licenceVersion: 1, since: "2026-12-17T00:00:00Z", pending: [], seen: {}, baseline: [] };
}

export function schedule(state: State, pushes: Push[], until: string) {
  const pending = new Map<string, Push>();
  for (const row of [...state.pending, ...pushes]) {
    const key = row.repo.toLowerCase();
    if (row.pushed > (state.seen[key]?.pushed ?? "") && row.pushed > (pending.get(key)?.pushed ?? "")) {
      pending.set(key, row);
    }
  }
  state.pending = [...pending.values()].sort((a, b) =>
    a.pushed === b.pushed ? (a.repo < b.repo ? -1 : 1) : a.pushed > b.pushed ? -1 : 1);
  state.since = until;
  state.discovered = true;
  return state.pending.slice(0, 300);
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
