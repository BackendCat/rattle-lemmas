import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scanTree } from "./corpus.mts";
import assert from "node:assert/strict";
import test from "node:test";
import { retryTime, stamp } from "./github.mts";
import { initial, record, schedule, upgradeState } from "./state.mts";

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

test("tree reads resolve abbreviated sample commits and preserve Unicode paths", () => {
  const directory = mkdtempSync(join(tmpdir(), "lemma-tree-"));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: directory, encoding: "utf8" }).trim();
  try {
    git("init", "--quiet", "--object-format=sha256");
    const file = "\u03bb.antt";
    writeFileSync(join(directory, file), "bad : (");
    git("add", file);
    git("-c", "user.name=fixture", "-c", "user.email=", "-c", "commit.gpgsign=false",
      "-c", "core.hooksPath=/dev/null", "commit", "--quiet", "-m", "fixture");
    const commit = git("rev-parse", "HEAD");
    const scan = scanTree(directory, "test/repo", commit.slice(0, 40), new Set());
    assert.equal(scan.commit, commit);
    assert.deepEqual(scan.skipped, [{ path: file, reason: "unbalanced" }]);
    const excluded = new Set([git("rev-parse", "HEAD:" + file)]);
    assert.equal(scanTree(directory, "test/repo", commit, excluded).files, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("old licence labels cannot survive a cache hit", () => {
  const state = initial();
  delete state.licenceVersion;
  record(state, { repo: "a/r", pushed: "2026-12-21" }, { commit: "old", files: 1, candidates: [], skipped: [] });
  const fresh = upgradeState(state);
  assert.deepEqual(fresh.seen, {});
  assert.equal(fresh.pending[0].repo, "a/r");
  assert.equal(fresh.discovered, false);
  assert.equal(upgradeState(fresh), fresh);
});
