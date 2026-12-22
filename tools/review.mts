import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { Candidate, Queued } from "./candidates.mts";
import { permissive } from "./licence.mts";
import { readJson, root } from "./paths.mts";
import type { Source } from "./card.ts";
import type { Scan } from "./corpus.mts";
import type { State } from "./state.mts";

export const answersPath = join(root, "data/answers.json");

export function reviewedAnswers(): Queued[] {
  return readJson(answersPath);
}

function location(source: Source) {
  return JSON.stringify([source.repo.toLowerCase(), source.commit, source.path, source.line]);
}

function retainUnread(old: Queued, next: Queued, reads: Map<string, Scan>) {
  const sources = [next.source, ...next.witnesses];
  const present = new Set(sources.map(location));
  const retained = [old.source, ...old.witnesses].filter(source => {
    const scan = reads.get(source.repo.toLowerCase());
    return (!scan || scan.skipped.some(file => file.path === source.path)) && !present.has(location(source));
  });
  if (!retained.length) return next;
  const restricted = sources.some(s => s.repo.toLowerCase() === old.source.repo.toLowerCase() &&
    s.path === old.source.path && !permissive.has(s.licence ?? ""));
  sources.push(...retained);
  const selected = !next.statement && old.statement && !restricted && retained.includes(old.source) ? old : next;
  const owners = new Set(sources.map(s => s.repo.split("/")[0].toLowerCase())).size;
  return { ...next, owners, source: selected.source, statement: selected.statement,
    witnesses: sources.filter(s => s !== selected.source),
    status: next.status === "link-only" && selected.statement ? selected.status : next.status };
}

// Discovery may change the preferred witness. Keep reviewed evidence pinned
// and store only its disposition in the queue, never the recipe itself.
export function mergeHarvest(prior: Queued[], found: Queued[], reviewed: Queued[], reads = new Map<string, Scan>()) {
  const rows = new Map(prior.map(row => [row.fingerprint, row]));
  for (const row of found) {
    const old = rows.get(row.fingerprint);
    rows.set(row.fingerprint, old ? retainUnread(old, row, reads) : row);
  }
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

export const removalsPath = join(root, "data/review-removals.json");

export function checkProposal(previous: Queued[], next: Queued[], previousAnswers: Queued[], removals: string[]) {
  const keys = new Set(next.map(row => row.fingerprint));
  const allowed = new Set(previousAnswers.map(row => row.fingerprint).filter(key => removals.includes(key)));
  const lost = previous.filter(row => !keys.has(row.fingerprint) && !allowed.has(row.fingerprint));
  if (lost.length) throw new Error("Unexplained removals from open harvest PR: " +
    lost.map(row => row.fingerprint).join(", "));
}

export function reviewEvidence(prior: Queued[], rows: Queued[], candidates: Candidate[]) {
  const main = new Map(prior.map(row => [row.fingerprint, row]));
  const evidence = new Map(candidates.map(c => [c.fingerprint + location(c.source), c]));
  return rows.filter(row => !isDeepStrictEqual(main.get(row.fingerprint), row)).map(row => {
    const unavailable: Source[] = [];
    const witnesses = [];
    for (const { repo, path, line, commit, licence } of [row.source, ...row.witnesses]) {
      const source = { repo, path, line, commit, licence };
      const candidate = evidence.get(row.fingerprint + location(source));
      if (!candidate) {
        unavailable.push(source);
        continue;
      }
      if (!/^[0-9a-f]{64}$/.test(candidate.proof)) throw new Error("Invalid proof digest");
      witnesses.push({ source, proofSha256: candidate.proof, normalizedLength: candidate.length });
    }
    return { fingerprint: row.fingerprint, witnesses, unavailable };
  });
}
