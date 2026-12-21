import assert from "node:assert/strict";
import test from "node:test";
import { retryTime, stamp } from "./github.mts";
import { initial, record, schedule } from "./state.mts";

test("a capped run keeps the backlog, ignores repeats and replaces moved heads", () => {
  const state = initial();
  const input = Array.from({ length: 302 }, (_, i) => ({ repo: "test/" + i, pushed: stamp(1000 * i) }));
  const batch = schedule(state, [...input, ...input], stamp(302000));
  assert.equal(batch.length, 300);
  assert.deepEqual(batch[0], input[301]);
  const scan = { commit: "a", files: 4, candidates: [], skipped: [] };
  for (const push of batch) assert.equal(record(state, push, scan), true);
  const resumed = JSON.parse(JSON.stringify(state));
  const push = { repo: "Test/301", pushed: stamp(303000) };
  assert.deepEqual(schedule(resumed, [...input, push], stamp(304000)), [push, input[1], input[0]]);
  assert.equal(record(resumed, push, { ...scan, files: 0 }), false);
  assert.equal(resumed.seen["test/301"].files, 4);
  assert.equal(record(resumed, input[1], { ...scan, commit: "b" }), true);
  assert.deepEqual(schedule(resumed, [], stamp(305000)), [input[0]]);
  assert.equal(resumed.since, stamp(305000));
});

test("honor the later of reset and Retry-After", () => {
  const headers = new Headers({ "x-ratelimit-remaining": "0", "x-ratelimit-reset": "65", "retry-after": "10" });
  assert.equal(retryTime(headers, 2000), 66000);
  headers.set("retry-after", "80");
  assert.equal(retryTime(headers, 2000), 82000);
});
