import assert from "node:assert/strict";
import test from "node:test";
import { join } from "node:path";
import type { Queued } from "./candidates.mts";
import { readJson, root } from "./paths.mts";
import { initial, record, schedule } from "./state.mts";
import { mergeHarvest, removeReviewed, reviewedAnswers } from "./review.mts";

const reviewed = reviewedAnswers();
const prior = readJson<Queued[]>(join(root, "data/queue.json"));
const scan = { commit: "a", files: 1, candidates: [], skipped: [] };

test("cold, failed and successive capped harvests retain all reviewed answers", () => {
  const state = initial();
  assert.equal(reviewed.length, 200);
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
    assert.equal(rows.filter(r => reviewed.some(a => a.fingerprint === r.fingerprint)).length, 200);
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
