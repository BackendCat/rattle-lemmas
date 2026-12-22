import assert from 'node:assert/strict';
import test from 'node:test';
import { validateState } from './checkpoint.mts';
import { initial } from './state.mts';

const pushed = '2026-12-18T00:00:00Z';
const valid = { ...initial(), since: pushed, pending: [{ repo: 'a/b', pushed }] };

test('checkpoints reject unsafe names, duplicate retries, broken evidence and restricted text', () => {
  const commit = 'a'.repeat(40);
  const source = { repo: 'c/d', path: 'src/A.antt', commit, line: 1, licence: 'MIT' };
  const row = {
    fingerprint: 'c'.repeat(64),
    statement: 'fact',
    source,
    length: 1,
    proof: 'd'.repeat(64),
  };
  const scan = { commit, candidates: [row], files: 1, skipped: [], pushed };
  const state = { ...valid, seen: { 'c/d': scan } };
  assert.deepEqual(validateState(state), state);
  for (const changes of [
    { seen: { 'c/d': { ...scan, files: 0 } } },
    { seen: { 'c/d': { ...scan, pushed: '2099-01-01T00:00:00Z' } } },
    { pending: [{ ...valid.pending[0], failures: 3, retryAfter: '2099-01-01T00:00:00Z' }] },
    { pending: [{ ...valid.pending[0], failures: 1, lastAttempt: '2099-01-01T00:00:00Z' }] },
    { licenceVersion: 2 },
    { since: 'bad' },
    { baseline: ['bad'] },
    { pending: [{ repo: '../x', pushed }] },
    { pending: [...valid.pending, ...valid.pending] },
    { seen: { 'e/f': scan } },
    { seen: { 'c/d': { ...scan, commit: 'b'.repeat(40) } } },
    { seen: { 'c/d': { ...scan, candidates: [{ ...row, proof: 'body' }] } } },
    {
      seen: { 'c/d': { ...scan, candidates: [{ ...row, source: { ...source, licence: null } }] } },
    },
  ]) {
    assert.throws(() => validateState({ ...state, ...changes }));
  }
});

test('a scan cannot count conflicting locations, skipped files or more paths than it read', () => {
  const commit = 'a'.repeat(40);
  const source = { repo: 'a/r', commit, path: 'Test.antt', line: 1, licence: 'MIT' };
  const row = {
    fingerprint: 'c'.repeat(64),
    statement: 'fact',
    proof: 'd'.repeat(64),
    length: 3,
    source,
  };
  const scan = { pushed, commit, files: 1, skipped: [], candidates: [row] };
  const check = (changes: object) =>
    validateState({ ...initial(), seen: { 'a/r': { ...scan, ...changes } } });
  const skipped = { path: source.path, reason: 'binary' };
  for (const changes of [
    { candidates: [row, { ...row, proof: 'e'.repeat(64) }] },
    { candidates: [row, { ...row, fingerprint: 'f'.repeat(64) }] },
    { files: 2, skipped: [skipped] },
    { skipped: [{ ...skipped, path: 'other.antt' }] },
    { files: 3, skipped: [skipped, skipped], candidates: [] },
    { candidates: [row, { ...row, source: { ...source, path: 'other.antt' } }] },
  ]) {
    assert.throws(() => check(changes));
  }
  check({ candidates: [row, { ...row, source: { ...source, line: 2 } }] });
});

test('forks at one Git location must agree on the proof, length and family', () => {
  const commit = 'a'.repeat(40);
  const source = { repo: 'one/r', commit, path: 'Test.antt', line: 1, licence: 'MIT' };
  const row = {
    fingerprint: 'c'.repeat(64),
    statement: 'fact',
    proof: 'd'.repeat(64),
    length: 3,
    source,
  };
  const scan = { pushed, commit, files: 1, skipped: [], candidates: [row] };
  const check = (changes: object) =>
    validateState({
      ...initial(),
      seen: {
        'one/r': scan,
        'two/r': {
          ...scan,
          candidates: [{ ...row, source: { ...source, repo: 'two/r' }, ...changes }],
        },
      },
    });
  assert.equal(Object.keys(check({}).seen).length, 2);
  for (const changes of [
    { proof: 'e'.repeat(64) },
    { length: 4 },
    { fingerprint: 'f'.repeat(64) },
  ]) {
    assert.throws(() => check(changes), /Conflicting/);
  }
});

test('versioned baselines supersede validated legacy copies and old scans become pending reads', () => {
  const baseline = ['a'.repeat(64)];
  assert.deepEqual(validateState({ ...valid, baseline }), valid);
  assert.ok(!('baseline' in initial()));
  const old = {
    since: pushed,
    baseline,
    discovered: true,
    lookups: ['missed/r'],
    pending: [{ repo: 'A/b', pushed: initial().since, failures: 1 }],
    seen: { 'a/b': { pushed, licence: 'MIT' }, 'other/r': { pushed: initial().since } },
  };
  const migrated = validateState(old);
  assert.deepEqual(migrated, {
    ...initial(),
    since: pushed,
    discovered: false,
    lookups: old.lookups,
    pending: [
      { repo: 'a/b', pushed, failures: 1 },
      { repo: 'other/r', pushed: initial().since },
    ],
  });
  assert.deepEqual(validateState(migrated), migrated);
  assert.throws(() => validateState({ ...old, baseline: ['bad'] }));
  assert.throws(() =>
    validateState({ ...old, seen: { 'a/b': { pushed: '2099-01-01T00:00:00Z' } } }),
  );
});
