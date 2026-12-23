import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { tempDir } from '../../cli/testing.mts';
import { SkipReason } from './candidates.mts';
import { scanTree } from './corpus.mts';
import { retryTime, stamp } from './github.mts';
import {
  BATCH_LIMIT,
  failedRead,
  initial,
  record,
  ScanOutcome,
  type State,
  scanResult,
  schedule,
} from './state.mts';
import { commitStaged, EMPTY_SCAN } from './test-support.mts';

const day = 86400000;

/** One push per second, starting at the given second. */
function pushes(prefix: string, count: number, firstSecond = 0) {
  return Array.from({ length: count }, (_, index) => ({
    repo: `${prefix}/${index}`,
    pushed: stamp((firstSecond + index) * 1000),
  }));
}

test('a capped run keeps the backlog, ignores repeats and replaces moved heads', () => {
  const state = initial();
  const input = pushes('test', BATCH_LIMIT + 2);
  const scan = { ...EMPTY_SCAN, commit: 'a', files: 4 };

  const batch = schedule(state, [...input, ...input], stamp(302000));
  assert.equal(batch.length, BATCH_LIMIT);
  assert.deepEqual(batch[0], input[301]);
  for (const push of batch) {
    assert.equal(record(state, push, scan), true);
  }

  const resumed = JSON.parse(JSON.stringify(state));
  const push = { repo: 'Test/301', pushed: stamp(303000) };
  assert.deepEqual(schedule(resumed, [...input, push], stamp(304000)), [push, input[1], input[0]]);
  assert.equal(record(resumed, push, { ...scan, files: 0 }), false);
  assert.equal(resumed.seen['test/301'].files, 4);
  assert.equal(record(resumed, input[1], { ...scan, commit: 'b' }), true);

  assert.deepEqual(schedule(resumed, [], stamp(305000)), [input[0]]);
  assert.equal(resumed.since, stamp(305000));
});

test('honor the later of reset and Retry-After', () => {
  const headers = new Headers({
    'x-ratelimit-remaining': '0',
    'x-ratelimit-reset': '65',
    'retry-after': '10',
  });
  assert.equal(retryTime(headers, 2000), 66000);

  headers.set('retry-after', '80');
  assert.equal(retryTime(headers, 2000), 82000);
});

test('tree reads resolve abbreviated sample commits and preserve Unicode paths', (t) => {
  const cwd = tempDir(t, 'lemma-tree-');
  const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const file = 'λ.antt';
  git('init', '--quiet', '--object-format=sha256');
  writeFileSync(join(cwd, file), 'bad : (');
  git('add', file);
  const commit = commitStaged(cwd);

  const scan = scanTree(cwd, 'test/repo', commit.slice(0, 40), new Set());
  assert.equal(scan.commit, commit);
  assert.deepEqual(scan.skipped, [{ path: file, reason: SkipReason.UNBALANCED }]);

  const pinned = new Set([git('rev-parse', `HEAD:${file}`)]);
  assert.equal(scanTree(cwd, 'test/repo', commit, pinned).files, 0);
});

test('three consecutive failures quarantine a repo for four weeks and success clears retries', () => {
  const state = { ...initial(), discovered: true };
  const push = { repo: 'a/b', pushed: stamp(0) };

  for (let failure = 0; failure < 3; failure++) {
    const [next] = schedule(state, [push], stamp(failure * day));
    assert.equal(next.repo, push.repo);
    failedRead(state, next, state.since);
  }
  assert.deepEqual(scanResult(state, state.since), {
    outcome: ScanOutcome.PARTIAL,
    pending: 1,
    quarantined: 1,
  });
  assert.deepEqual(schedule(state, [{ ...push, pushed: stamp(3 * day) }], stamp(29 * day)), []);

  const [retry] = schedule(state, [], stamp(30 * day));
  assert.equal(retry.repo, push.repo);
  assert.equal(retry.pushed, stamp(3 * day));
  record(state, retry, EMPTY_SCAN);
  assert.deepEqual(scanResult(state, state.since), {
    outcome: ScanOutcome.COMPLETE,
    pending: 0,
    quarantined: 0,
  });

  const [fresh] = schedule(state, [{ ...push, pushed: stamp(31 * day) }], stamp(32 * day));
  failedRead(state, fresh, state.since);
  assert.equal(scanResult(state, state.since).quarantined, 0);
});

test('old pending reads get capacity even when each window fills a new batch', () => {
  const state = initial();
  state.pending = pushes('old', 60);

  for (let round = 1; round <= 2; round++) {
    const arrivals = pushes(`fresh-${round}`, BATCH_LIMIT, round * BATCH_LIMIT);
    const batch = schedule(state, arrivals, stamp((round + 1) * 300000));
    assert.equal(batch.length, BATCH_LIMIT);
    assert.equal(batch.filter((push) => push.repo.startsWith('old/')).length, 30);
    for (const push of batch) {
      record(state, push, EMPTY_SCAN);
    }
  }

  assert.ok(!state.pending.some((push) => push.repo.startsWith('old/')));
});

test('four cohorts of old failures cannot occupy the local reserve or persist across weekly samples', () => {
  const old = pushes('old', 120).map((push) => ({ ...push, failures: 3 }));
  const healthy = { repo: 'old/healthy', pushed: stamp(121000) };
  const fresh = pushes('fresh', BATCH_LIMIT, 200);

  const local = initial();
  local.pending = [...old, healthy];
  const localBatch = schedule(local, fresh, stamp(500000));
  assert.ok(localBatch.some((push) => push.repo === healthy.repo));

  const weeks = Array.from({ length: 52 }, (_, index) => stamp((index + 1) * 7 * day));
  const batches = weeks.map((until) =>
    schedule(initial(), [...old, healthy, ...fresh], until, true),
  );
  assert.ok(batches.every((batch) => batch.length === BATCH_LIMIT));
  const selected = batches.filter((batch) => batch.some((push) => push.repo === healthy.repo));
  assert.ok(selected.length > 0 && selected.length < weeks.length);
});

for (const arrivals of [BATCH_LIMIT, BATCH_LIMIT + 20]) {
  test(`${arrivals} steady arrivals leave room for untried reads and rotate eligible retries`, () => {
    const state = initial();
    const retries = pushes('retry', 4).map((push) => ({ ...push, failures: 1 }));
    state.pending = [...retries, ...pushes('old', 30, 10)];

    const firstBatch = runWeek(state, arrivals, 1);
    assert.ok(firstBatch.some((push) => push.repo.startsWith('old/')));

    const batches = [firstBatch, ...[2, 3, 4].map((week) => runWeek(state, arrivals, week))];
    const tried = batches.flat().filter((push) => push.repo.startsWith('retry/'));
    assert.equal(new Set(tried.map((push) => push.repo)).size, retries.length);
  });
}

/** Every retry fails again, and every other read succeeds. */
function runWeek(state: State, arrivals: number, week: number) {
  const fresh = pushes(`new-${week}`, arrivals, week * 400);
  const batch = schedule(state, fresh, stamp((week + 1) * 400000));
  assert.equal(batch.length, BATCH_LIMIT);
  for (const push of batch) {
    if (push.failures) {
      failedRead(state, push, state.since);
    } else {
      record(state, push, EMPTY_SCAN);
    }
  }

  return batch;
}
