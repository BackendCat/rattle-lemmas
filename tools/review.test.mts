import assert from "node:assert/strict";
import test from "node:test";
import { join } from "node:path";
import type { Queued } from "./candidates.mts";
import { readJson, root } from "./paths.mts";
import { initial, record, schedule } from "./state.mts";
import { checkProposal, mergeHarvest, removeReviewed, reviewEvidence, reviewedAnswers } from "./review.mts";

const reviewed = reviewedAnswers();
const prior = readJson<Queued[]>(join(root, "data/queue.json"));
const scan = { commit: "a", files: 1, candidates: [], skipped: [] };

test("cold, failed and successive capped harvests retain all reviewed answers", () => {
  const state = initial();
  const keys = new Set(reviewed.map(row => row.fingerprint));
  assert.equal(keys.size, reviewed.length);
  let rows = mergeHarvest([], [], reviewed);
  assert.equal(rows.length, reviewed.length);
  assert.ok(!rows.some(r => r.answer));
  const key = reviewed[0].fingerprint;
  assert.throws(() => removeReviewed(state, [], reviewed, key), /complete/);
  const pushes = Array.from({ length: 301 }, (_, i) => ({ repo: "org/" + i, pushed: "2026-12-21" }));
  const batch = schedule(state, pushes, "2026-12-22");
  for (const push of batch.slice(1)) record(state, push, scan);
  assert.throws(() => removeReviewed(state, [], reviewed, key), /complete/);
  for (const push of [...state.pending]) {
    rows = mergeHarvest(rows, prior.slice(0, 10), reviewed);
    assert.deepEqual(new Set(rows.map(row => row.fingerprint).filter(key => keys.has(key))), keys);
    record(state, push, scan);
  }
  assert.throws(() => removeReviewed(state, [], reviewed, key), /complete/);
  assert.deepEqual(reviewedAnswers(), reviewed);
});

test("removal needs a complete scan, exact fingerprint and missing family", () => {
  const state = initial();
  schedule(state, [], "2026-12-22");
  const row = reviewed[0];
  for (const { repo } of [row.source, ...row.witnesses]) record(state, { repo, pushed: state.since }, scan);
  assert.throws(() => removeReviewed(state, [], [row], row.fingerprint.slice(0, 7)));
  assert.throws(() => removeReviewed(state, [row], [row], row.fingerprint), /present/);
  assert.deepEqual(removeReviewed(state, [], [row], row.fingerprint), []);
});

test("partial rediscovery keeps unread and skipped evidence without duplicating witnesses", () => {
  const row = prior.find(r => r.statement && r.owners >= 4)!;
  const witness = row.witnesses[0];
  const other = row.witnesses[1];
  const partial: Queued = { ...row, statement: null, source: witness, witnesses: [other], status: "link-only" };
  const reads = new Map([[row.source.repo.toLowerCase(), { ...scan,
    skipped: [{ path: row.source.path, reason: "too-large" as const }] }]]);
  const [merged] = mergeHarvest([row], [partial], [], reads);
  assert.equal(merged.statement, row.statement);
  assert.deepEqual(merged.source, row.source);
  assert.equal(merged.owners, row.owners);
  assert.deepEqual(new Set(merged.witnesses), new Set(row.witnesses));
  assert.equal(merged.witnesses.length, row.witnesses.length);
});

test("a successful read can withdraw text when the selected source loses its licence", () => {
  const row = prior.find(r => r.statement)!;
  const source = { ...row.source, licence: null, commit: "b".repeat(40) };
  const changed: Queued = { ...row, statement: null, source, status: "link-only" };
  const reads = new Map([[row.source.repo.toLowerCase(), scan]]);
  const [merged] = mergeHarvest([row], [changed], [], reads);
  assert.equal(merged.statement, null);
  assert.deepEqual(merged.source, source);
  assert.ok(!merged.witnesses.includes(row.source));
});

test("an open proposal cannot lose a fingerprint without a matching reviewed removal", () => {
  const [a, b] = reviewed;
  assert.doesNotThrow(() => checkProposal([a, b], [b, a], [], []));
  assert.throws(() => checkProposal([a, b], [a], [], []), new RegExp(b.fingerprint));
  assert.throws(() => checkProposal([a, b], [a], [b], [a.fingerprint]), /unexplained/i);
  assert.throws(() => checkProposal([a, b], [a], [], [b.fingerprint]), /unexplained/i);
  assert.doesNotThrow(() => checkProposal([a, b], [a], [b], [b.fingerprint]));
});

test("review evidence contains only changed families, locations, proof digests and normalized lengths", () => {
  const [row, unchanged] = prior;
  const candidates = [row.source, ...row.witnesses].map((source, i) => ({
    source, fingerprint: row.fingerprint, proof: i.toString(16).padStart(64, "0"), length: i + 1, statement: "private",
  }));
  const evidence = reviewEvidence([unchanged], [unchanged, row], candidates);
  assert.deepEqual(evidence, [{
    fingerprint: row.fingerprint,
    witnesses: candidates.map(c => ({ source: c.source, proofSha256: c.proof, normalizedLength: c.length })),
    unavailable: [],
  }]);
  assert.deepEqual(reviewEvidence([], [row], candidates.slice(1))[0].unavailable, [row.source]);
  assert.throws(() => reviewEvidence([], [row], [{ ...candidates[0], proof: "body" }]), /digest/);
});

test("later batches respect a cached restriction on a newer revision of the same file", () => {
  const row = prior.find(r => r.statement)!;
  const updated = { ...row.source, licence: "custom", commit: "b".repeat(40) };
  const source = { ...row.witnesses[0], licence: null };
  const changed: Queued = { ...row, source, witnesses: [updated], statement: null, status: "link-only" };
  const [merged] = mergeHarvest([row], [changed], []);
  assert.equal(merged.statement, null);
  assert.equal(merged.status, "link-only");
  assert.ok(merged.witnesses.includes(updated));
});
