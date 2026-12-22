import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scanTree } from "./corpus.mts";
import assert from "node:assert/strict";
import test from "node:test";
import { retryTime, stamp } from "./github.mts";
import { failedRead, initial, record, scanResult, schedule, upgradeState } from "./state.mts";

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

test("three consecutive failures quarantine a repo for four weeks and success clears retries", () => {
  const state = initial();
  const day = 86400000;
  const push = { repo: "a/b", pushed: stamp(0) };
  for (let i = 0; i < 3; i++) {
    const [next] = schedule(state, [push], stamp(i * day));
    assert.equal(next.repo, push.repo);
    failedRead(state, next, state.since);
  }
  assert.deepEqual(scanResult(state, state.since), { outcome: "partial", pending: 1, quarantined: 1 });
  assert.deepEqual(schedule(state, [{ ...push, pushed: stamp(3 * day) }], stamp(29 * day)), []);
  const [retry] = schedule(state, [], stamp(30 * day));
  assert.equal(retry.repo, push.repo);
  assert.equal(retry.pushed, stamp(3 * day));
  record(state, retry, { commit: null, candidates: [], files: 0, skipped: [] });
  assert.deepEqual(scanResult(state, state.since), { outcome: "complete", pending: 0, quarantined: 0 });
  const [fresh] = schedule(state, [{ ...push, pushed: stamp(31 * day) }], stamp(32 * day));
  failedRead(state, fresh, state.since);
  assert.equal(scanResult(state, state.since).quarantined, 0);
});

test("old pending reads get capacity even when each window fills a new batch", () => {
  const state = initial();
  const old = Array.from({ length: 60 }, (_, i) => ({ repo: "old/" + i, pushed: stamp(i * 1000) }));
  state.pending = [...old];
  for (let round = 1; round <= 2; round++) {
    const arrivals = Array.from({ length: 300 }, (_, i) => ({
      repo: "fresh/" + round + "-" + i, pushed: stamp((round * 300 + i) * 1000),
    }));
    const batch = schedule(state, arrivals, stamp((round + 1) * 300000));
    assert.equal(batch.length, 300);
    assert.equal(batch.filter(row => row.repo.startsWith("old/")).length, 30);
    for (const row of batch) record(state, row, { commit: null, files: 0, skipped: [], candidates: [] });
  }
  assert.ok(!state.pending.some(row => row.repo.startsWith("old/")));
});

test("four cohorts of old failures cannot occupy the local reserve or persist across weekly samples", () => {
  const old = Array.from({ length: 120 }, (_, i) => ({ repo: "old/" + i, pushed: stamp(i * 1000), failures: 3 }));
  const healthy = { repo: "old/healthy", pushed: stamp(121000) };
  const local = initial();
  local.pending = [...old, healthy];
  let selected = 0;
  const fresh = Array.from({ length: 300 }, (_, i) => ({ repo: "fresh/" + i, pushed: stamp(200000 + i * 1000) }));
  assert.ok(schedule(local, fresh, stamp(500000)).some(p => p.repo === healthy.repo));
  for (let week = 0; week < 52; week++) {
    const batch = schedule(initial(), [...old, healthy, ...fresh], stamp((week + 1) * 7 * 86400000), true);
    assert.equal(batch.length, 300);
    if (batch.some(p => p.repo === healthy.repo)) selected++;
  }
  assert.ok(selected > 0 && selected < 52);
});

test("steady arrivals leave room for untried reads and rotate eligible retries", () => {
  for (const arrivals of [300, 320]) {
    const state = initial();
    state.pending = [
      ...Array.from({ length: 4 }, (_, i) => ({ repo: "retry/" + i, failures: 1, pushed: stamp(i * 1000) })),
      ...Array.from({ length: 30 }, (_, i) => ({ repo: "old/" + i, pushed: stamp(10000 + i * 1000) })),
    ];
    const tried = new Set<string>();
    for (let week = 1; week <= 4; week++) {
      const fresh = Array.from({ length: arrivals }, (_, i) =>
        ({ repo: "new/" + week + "-" + i, pushed: stamp((week * 400 + i) * 1000) }));
      const batch = schedule(state, fresh, stamp((week + 1) * 400000));
      assert.equal(batch.length, 300);
      if (week === 1) assert.ok(batch.some(row => row.repo.startsWith("old/")));
      for (const row of batch) {
        if (row.failures) {
          tried.add(row.repo);
          failedRead(state, row, state.since);
        } else record(state, row, { commit: null, files: 0, skipped: [], candidates: [] });
      }
    }
    assert.equal(tried.size, 4);
  }
});
