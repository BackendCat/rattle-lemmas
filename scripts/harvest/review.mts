import { join } from 'node:path';
import type { Source } from '../../cli/catalog/card.mts';
import { readRecords, records } from '../../cli/catalog/jsonl.mts';
import { hashSchema, RETIREMENTS_PATH, type Retirement } from '../../cli/catalog/retirements.mts';
import { ROOT, readJson } from '../../cli/paths.mts';
import type { Candidate, Queued } from './candidates.mts';
import { pastRetirementsSchema } from './evidence.mts';
import type { State } from './state.mts';

export function readRetirements(): Retirement[] {
  return pastRetirementsSchema.parse(readJson(RETIREMENTS_PATH));
}

export const witnessesPath = join(ROOT, 'data/harvest-witnesses.json');
export type Witness = Pick<Candidate, 'fingerprint' | 'source' | 'proof'>;

export const queuePath = join(ROOT, 'data/queue.jsonl');
export function readQueue(): Queued[] {
  const rows = records<Queued>(queuePath, { unique: 'fingerprint' });
  const path = join(ROOT, 'data/queue-proofs.jsonl');
  const entries = readRecords<{ fingerprint: string; proofs: string[] }>(path, {
    unique: 'fingerprint',
  });
  const external = new Map<string, string[]>();
  const needed = new Set(rows.filter((r) => r.proofs === undefined).map((r) => r.fingerprint));
  for (const { value } of entries) {
    if (!needed.has(value.fingerprint)) {
      throw new Error(`Unexpected queue-proofs.jsonl entry ${value.fingerprint}`);
    }
    external.set(value.fingerprint, value.proofs);
  }
  for (const { fingerprint, proofs, witnesses } of rows) {
    const digests = proofs === undefined ? external.get(fingerprint) : proofs;
    if (
      !hashSchema.safeParse(fingerprint).success ||
      !Array.isArray(witnesses) ||
      !Array.isArray(digests) ||
      digests.length !== witnesses.length + 1 ||
      digests.some((p) => !hashSchema.safeParse(p).success)
    ) {
      throw new Error(`Invalid queue proof digests for ${fingerprint}`);
    }
  }
  originalProofs = external;
  return rows;
}

export function reviewedAnswers(): Queued[] {
  return records(join(ROOT, 'data/answers.jsonl'), { unique: 'fingerprint' });
}

export function sourceLocation(source: Source) {
  return JSON.stringify([source.repo.toLowerCase(), source.commit, source.path, source.line]);
}

// Commits and line numbers locate a particular observation. The same proof
// can move in the file or survive a push without becoming a new witness.
export function witnessKey({ fingerprint, source, proof }: Witness) {
  return JSON.stringify([fingerprint, source.repo.toLowerCase(), source.path, proof]);
}

// Original queue rows are immutable and predate stored proof digests.
let originalProofs: Map<string, string[]>;
export function queueWitnesses({ fingerprint, source, witnesses, proofs }: Queued): Witness[] {
  if (proofs === undefined) {
    if (!originalProofs) readQueue();
    proofs = originalProofs.get(fingerprint);
  }
  if (!Array.isArray(proofs) || proofs.length !== witnesses.length + 1) {
    throw new Error(`Missing queue proof digests for ${fingerprint}`);
  }
  return [source, ...witnesses].map((source, i) => ({ fingerprint, source, proof: proofs[i] }));
}

// Forks can supply separate attribution, but the bytes at a Git location are fixed.
export function checkLocations(
  candidates: Candidate[],
  prior: Queued[] = [],
  saved: Witness[] = [],
) {
  const locations = new Map<string, Witness | Candidate>();
  const seen = new Set<string>();
  function remember(row: Witness | Candidate) {
    const { commit, path, line } = row.source;
    const key = JSON.stringify([commit, path, line]);
    if (typeof row.proof !== 'string' || !/^[0-9a-f]{64}$/.test(row.proof)) {
      throw new Error('Invalid proof digest');
    }
    const old = locations.get(key);
    if (
      old &&
      (old.fingerprint !== row.fingerprint ||
        old.proof !== row.proof ||
        ('length' in old && 'length' in row && old.length !== row.length))
    ) {
      throw new Error(`Conflicting harvest evidence at ${key}`);
    }
    locations.set(key, row);
  }
  for (const row of prior.flatMap(queueWitnesses)) {
    remember(row);
    seen.add(witnessKey(row));
  }
  for (const row of saved) {
    remember(row);
    const key = witnessKey(row);
    if (seen.has(key)) throw new Error('Duplicate harvest witness');
    seen.add(key);
  }
  candidates.forEach(remember);
  return seen;
}

// Queue rows are immutable snapshots. Additional locations never carry text
// or change the owner count used to check a snapshot or reviewed answer.
export function propose(
  prior: Queued[],
  saved: Witness[],
  found: Queued[],
  candidates: Candidate[],
  retirements: Retirement[] = [],
  confirmed = new Set<string>(),
) {
  const seen = checkLocations(candidates, prior, saved);
  const retired = new Set(retirements.map((r) => r.fingerprint));
  const revived = new Set<string>();
  const committed = new Set(prior.map((row) => row.fingerprint));
  const families = found.filter((r) => !committed.has(r.fingerprint));
  const admitted = new Set(families.flatMap((r) => [r.source, ...r.witnesses].map(sourceLocation)));
  const witnesses: Witness[] = [];
  const evidence = [];
  const observed = new Set<string>();
  for (const { fingerprint, source, proof, length } of candidates) {
    const key = witnessKey({ fingerprint, source, proof });
    if (
      observed.has(key) ||
      !(committed.has(fingerprint) || admitted.has(sourceLocation(source)))
    ) {
      continue;
    }
    observed.add(key);
    // A single witness, even at the original location, lifts retirement.
    if (retired.has(fingerprint)) {
      if (!confirmed.has(source.repo.toLowerCase())) continue;
      revived.add(fingerprint);
    } else if (seen.has(key)) {
      continue;
    }
    if (committed.has(fingerprint) && !seen.has(key)) {
      witnesses.push({ fingerprint, source, proof });
    }
    evidence.push({ fingerprint, source, proofSha256: proof, normalizedLength: length });
  }
  return {
    rows: prior.concat(families),
    witnesses: saved.concat(witnesses),
    evidence,
    retirements: retirements.filter((r) => !revived.has(r.fingerprint)),
    revived: [...revived],
  };
}

export function witnessSources(row: Queued, saved: Witness[]) {
  const extra = saved.filter((w) => w.fingerprint === row.fingerprint).map((w) => w.source);
  return [row.source, ...row.witnesses, ...extra];
}

export function checkRetirementHeads(
  { fingerprint, scan, extractionChange }: Retirement,
  rows: Queued[],
  saved: Witness[],
) {
  const row = rows.find((row) => row.fingerprint === fingerprint);
  if (!row) throw new Error(`Unknown retired family ${fingerprint}`);
  const sources = witnessSources(row, saved);
  if (sources.some((s) => !Object.hasOwn(scan.heads, s.repo.toLowerCase()))) {
    throw new Error(`Missing retirement witness heads for ${fingerprint}`);
  }
  // A fork at the same commit also contains the recorded files.
  const revisions = new Set(sources.map((s) => s.commit));
  for (const [repo, head] of Object.entries(scan.heads)) {
    if (head && revisions.has(head) && !extractionChange) {
      throw new Error(
        'Retirement at witness revision ' +
          repo +
          '@' +
          head +
          ' for ' +
          fingerprint +
          ' requires a documented extraction change',
      );
    }
  }
}

export function requireComplete(state: State, row: Queued, saved: Witness[]) {
  const sources = witnessSources(row, saved);
  if (
    !state.discovered ||
    state.lookups.length > 0 ||
    state.pending.length > 0 ||
    sources.some((s) => {
      const scan = state.seen[s.repo.toLowerCase()];
      return !scan || scan.skipped.some((file) => file.path === s.path);
    })
  ) {
    throw new Error('A complete scan including all witnesses is required');
  }
  const repos = sources.map((s) => s.repo.toLowerCase());
  return {
    through: state.since,
    repositoriesSeen: Object.keys(state.seen).length,
    heads: Object.fromEntries(repos.map((repo) => [repo, state.seen[repo].commit])),
  };
}
