import assert from "node:assert/strict";
import test from "node:test";
import { restoreCheckpoint, validateState } from "./checkpoint.mts";
import { initial } from "./state.mts";

const pushed = "2026-12-18T00:00:00Z";
const valid = { ...initial(), since: pushed, pending: [{ repo: "a/b", pushed }] };

test("a corrupt cache and invalid artifact fall through to the last good checkpoint", () => {
  const warnings: string[] = [];
  const restored = restoreCheckpoint([
    { name: "cache", load: () => "{" },
    { name: "latest", load: () => '{"licenceVersion":1}' },
    { name: "older", load: () => JSON.stringify(valid) },
  ], m => warnings.push(m));
  assert.deepEqual(restored, valid);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /cache/);
  assert.match(warnings[1], /latest/);
  assert.deepEqual(restoreCheckpoint([], m => warnings.push(m)), initial());
  assert.match(warnings[2], /Cold/);
});

test("checkpoints reject unsafe names, duplicate retries, broken evidence and restricted text", () => {
  const commit = "a".repeat(40);
  const source = { repo: "c/d", path: "src/A.antt", commit, line: 1, licence: "MIT" };
  const row = { fingerprint: "c".repeat(64), statement: "fact", source, length: 1, proof: "d".repeat(64) };
  const scan = { commit, candidates: [row], files: 1, skipped: [], pushed };
  const state = { ...valid, seen: { "c/d": scan } };
  assert.deepEqual(validateState(state), state);
  for (const changes of [
    { licenceVersion: 2 }, { since: "bad" }, { baseline: ["bad"] }, { pending: [{ repo: "../x", pushed }] },
    { pending: [...valid.pending, ...valid.pending] }, { seen: { "e/f": scan } },
    { seen: { "c/d": { ...scan, commit: "b".repeat(40) } } },
    { seen: { "c/d": { ...scan, candidates: [{ ...row, proof: "body" }] } } },
    { seen: { "c/d": { ...scan, candidates: [{ ...row, source: { ...source, licence: null } }] } } },
  ]) assert.throws(() => validateState({ ...state, ...changes }));
});
