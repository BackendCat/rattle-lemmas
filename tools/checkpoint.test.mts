import assert from "node:assert/strict";
import test from "node:test";
import { validateState } from "./checkpoint.mts";
import { initial } from "./state.mts";

const pushed = "2026-12-18T00:00:00Z";
const valid = { ...initial(), since: pushed, pending: [{ repo: "a/b", pushed }] };

test("checkpoints reject unsafe names, duplicate retries, broken evidence and restricted text", () => {
  const commit = "a".repeat(40);
  const source = { repo: "c/d", path: "src/A.antt", commit, line: 1, licence: "MIT" };
  const row = { fingerprint: "c".repeat(64), statement: "fact", source, length: 1, proof: "d".repeat(64) };
  const scan = { commit, candidates: [row], files: 1, skipped: [], pushed };
  const state = { ...valid, seen: { "c/d": scan } };
  assert.deepEqual(validateState(state), state);
  for (const changes of [
    { seen: { "c/d": { ...scan, files: 0 } } }, { seen: { "c/d": { ...scan, pushed: "2099-01-01T00:00:00Z" } } },
    { pending: [{ ...valid.pending[0], failures: 3, retryAfter: "2099-01-01T00:00:00Z" }] },
    { licenceVersion: 2 }, { since: "bad" }, { baseline: ["bad"] }, { pending: [{ repo: "../x", pushed }] },
    { pending: [...valid.pending, ...valid.pending] }, { seen: { "e/f": scan } },
    { seen: { "c/d": { ...scan, commit: "b".repeat(40) } } },
    { seen: { "c/d": { ...scan, candidates: [{ ...row, proof: "body" }] } } },
    { seen: { "c/d": { ...scan, candidates: [{ ...row, source: { ...source, licence: null } }] } } },
  ]) assert.throws(() => validateState({ ...state, ...changes }));
});
