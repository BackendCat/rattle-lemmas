import { join } from "node:path";
import type { Queued } from "./candidates.mts";
import { readJson, root } from "./paths.mts";
import type { State } from "./state.mts";

export const answersPath = join(root, "data/answers.json");

export function reviewedAnswers(): Queued[] {
  return readJson(answersPath);
}

// Discovery may change the preferred witness. Keep reviewed evidence pinned
// and store only its disposition in the queue, never the recipe itself.
export function mergeHarvest(prior: Queued[], found: Queued[], reviewed: Queued[]) {
  const rows = new Map([...prior, ...found].map(row => [row.fingerprint, row]));
  for (const { answer, ...row } of reviewed) {
    if (!answer) throw new Error("Missing reviewed recipe");
    rows.set(row.fingerprint, row);
  }
  return [...rows.values()].sort((a, b) => b.owners - a.owners || a.fingerprint.localeCompare(b.fingerprint));
}

export function removeReviewed(state: State, found: Queued[], reviewed: Queued[], key: string) {
  const row = reviewed.find(r => r.fingerprint === key);
  if (!row) throw new Error("Expected an exact reviewed fingerprint");
  if (!state.discovered || state.pending.length || [row.source, ...row.witnesses].some(s => {
    const scan = state.seen[s.repo.toLowerCase()];
    return !scan || scan.skipped.some(file => file.path === s.path);
  })) throw new Error("A complete scan including all witnesses is required");
  if (found.some(r => r.fingerprint === key)) throw new Error("Family still present");
  return reviewed.filter(r => r !== row);
}
