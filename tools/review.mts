import { join } from "node:path";
import { retirements, type Retirement } from "./evidence.mts";
import type { Candidate, Queued } from "./candidates.mts";
import { readJson, root } from "./paths.mts";
import type { Source } from "./card.ts";
import type { State } from "./state.mts";

export const answersPath = join(root, "data/answers.json");
export const retirementsPath = join(root, "data/review-retirements.json");
export function readRetirements(): Retirement[] {
  return retirements.parse(readJson(retirementsPath));
}

export const witnessesPath = join(root, "data/harvest-witnesses.json");
export type Witness = Pick<Candidate, "fingerprint" | "source">;

export function reviewedAnswers(): Queued[] {
  return readJson(answersPath);
}

export function sourceLocation(source: Source) {
  return JSON.stringify([source.repo.toLowerCase(), source.commit, source.path, source.line]);
}

// Forks can supply separate attribution, but the bytes at a Git location
// are fixed. Queue snapshots retain the fingerprint, not the proof digest.
export function checkLocations(candidates: Candidate[], prior: Queued[] = [], saved: Witness[] = []) {
  const locations = new Map<string, Witness | Candidate>();
  function remember(row: Witness | Candidate) {
    const { commit, path, line } = row.source;
    const key = JSON.stringify([commit, path, line]);
    const old = locations.get(key);
    if (old && (old.fingerprint !== row.fingerprint || ("proof" in old && "proof" in row &&
        (old.proof !== row.proof || old.length !== row.length)))) {
      throw new Error("Conflicting harvest evidence at " + key);
    }
    locations.set(key, row);
  }
  for (const row of prior) {
    remember(row);
    for (const source of row.witnesses) remember({ fingerprint: row.fingerprint, source });
  }
  saved.forEach(remember);
  candidates.forEach(remember);
}

// Queue rows are immutable snapshots. Additional locations never carry text
// or change the owner count used to check a snapshot or reviewed answer.
export function propose(prior: Queued[], saved: Witness[], found: Queued[], candidates: Candidate[],
  retirements: Retirement[] = [], confirmed = new Set<string>()) {
  checkLocations(candidates, prior, saved);
  const retired = new Set(retirements.map(r => r.fingerprint));
  const revived = new Set<string>();
  const committed = new Set(prior.map(row => row.fingerprint));
  const families = found.filter(r => !committed.has(r.fingerprint));
  const admitted = new Set(families.map(r => r.fingerprint));
  const seen = new Set(saved.map(w => sourceLocation(w.source)));
  for (const row of prior) {
    for (const source of [row.source, ...row.witnesses]) seen.add(sourceLocation(source));
  }
  const witnesses: Witness[] = [];
  const evidence = [];
  const observed = new Set<string>();
  for (const { fingerprint, source, proof, length } of candidates) {
    const key = sourceLocation(source);
    if (observed.has(key) || !(committed.has(fingerprint) || admitted.has(fingerprint))) continue;
    observed.add(key);
    // A single witness, even at the original location, lifts retirement.
    if (retired.has(fingerprint)) {
      if (!confirmed.has(source.repo.toLowerCase())) continue;
      revived.add(fingerprint);
    } else if (seen.has(key)) continue;
    if (!/^[0-9a-f]{64}$/.test(proof)) throw new Error("Invalid proof digest");
    if (committed.has(fingerprint) && !seen.has(key)) witnesses.push({ fingerprint, source });
    evidence.push({ fingerprint, source, proofSha256: proof, normalizedLength: length });
  }
  return { rows: prior.concat(families), witnesses: saved.concat(witnesses), evidence,
    retirements: retirements.filter(r => !revived.has(r.fingerprint)), revived: [...revived] };
}

export function witnessSources(row: Queued, saved: Witness[]) {
  const extra = saved.filter(w => w.fingerprint === row.fingerprint).map(w => w.source);
  return [row.source, ...row.witnesses, ...extra];
}

export function checkRetirementHeads({ fingerprint, scan, extractionChange }: Retirement, rows: Queued[], saved: Witness[]) {
  const row = rows.find(row => row.fingerprint === fingerprint);
  if (!row) throw new Error("Unknown retired family " + fingerprint);
  const sources = witnessSources(row, saved);
  if (sources.some(s => !Object.hasOwn(scan.heads, s.repo.toLowerCase()))) {
    throw new Error("Missing retirement witness heads for " + fingerprint);
  }
  // A fork at the same commit also contains the recorded files.
  const revisions = new Set(sources.map(s => s.commit));
  for (const [repo, head] of Object.entries(scan.heads)) {
    if (head && revisions.has(head) && !extractionChange) {
      throw new Error("Retirement at witness revision " + repo + "@" + head + " for " + fingerprint +
        " requires a documented extraction change");
    }
  }
}

export function requireComplete(state: State, row: Queued, saved: Witness[]) {
  const sources = witnessSources(row, saved);
  if (!state.discovered || state.lookups.length || state.pending.length || sources.some(s => {
    const scan = state.seen[s.repo.toLowerCase()];
    return !scan || scan.skipped.some(file => file.path === s.path);
  })) throw new Error("A complete scan including all witnesses is required");
  const repos = sources.map(s => s.repo.toLowerCase());
  return { through: state.since, repositoriesSeen: Object.keys(state.seen).length,
    heads: Object.fromEntries(repos.map(repo => [repo, state.seen[repo].commit])) };
}
