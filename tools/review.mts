import { join } from "node:path";
import type { Candidate, Queued } from "./candidates.mts";
import { readJson, root } from "./paths.mts";
import type { Source } from "./card.ts";
import type { State } from "./state.mts";

export const answersPath = join(root, "data/answers.json");
export const removalsPath = join(root, "data/review-removals.json");
export const witnessesPath = join(root, "data/harvest-witnesses.json");
export type Witness = Pick<Candidate, "fingerprint" | "source">;

export function reviewedAnswers(): Queued[] {
  return readJson(answersPath);
}

function location(fingerprint: string, source: Source) {
  return JSON.stringify([fingerprint, source.repo.toLowerCase(), source.commit, source.path, source.line]);
}

// Queue rows are immutable snapshots. Additional locations never carry text
// or change the owner count used to check a snapshot or reviewed answer.
export function propose(prior: Queued[], saved: Witness[], found: Queued[], candidates: Candidate[],
  removals: string[]) {
  const committed = new Set(prior.map(row => row.fingerprint));
  const families = found.filter(r => !committed.has(r.fingerprint) && !removals.includes(r.fingerprint));
  const admitted = new Set(families.map(r => r.fingerprint));
  const seen = new Set(saved.map(w => location(w.fingerprint, w.source)));
  for (const row of prior) {
    for (const source of [row.source, ...row.witnesses]) seen.add(location(row.fingerprint, source));
  }
  const witnesses: Witness[] = [];
  const evidence = [];
  for (const { fingerprint, source, proof, length } of candidates) {
    const key = location(fingerprint, source);
    if (seen.has(key) || !(committed.has(fingerprint) || admitted.has(fingerprint))) continue;
    seen.add(key);
    if (!/^[0-9a-f]{64}$/.test(proof)) throw new Error("Invalid proof digest");
    if (committed.has(fingerprint)) witnesses.push({ fingerprint, source });
    evidence.push({ fingerprint, source, proofSha256: proof, normalizedLength: length });
  }
  return { rows: prior.concat(families), witnesses: saved.concat(witnesses), evidence };
}

export function requireComplete(state: State, row: Queued, saved: Witness[]) {
  const extra = saved.filter(w => w.fingerprint === row.fingerprint).map(w => w.source);
  if (!state.discovered || state.lookups.length || state.pending.length || [row.source, ...row.witnesses, ...extra].some(s => {
    const scan = state.seen[s.repo.toLowerCase()];
    return !scan || scan.skipped.some(file => file.path === s.path);
  })) throw new Error("A complete scan including all witnesses is required");
}
