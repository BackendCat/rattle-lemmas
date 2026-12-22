import assert from 'node:assert/strict';
import test from 'node:test';
import { Licence } from '../../cli/catalog/card.mts';
import { SkipReason } from './candidates.mts';
import { validateState } from './checkpoint.mts';
import { initial } from './state.mts';

const pushed = '2026-12-18T00:00:00Z';
const valid = { ...initial(), since: pushed, pending: [{ repo: 'a/b', pushed }] };

const commit = 'a'.repeat(40);

function candidateIn(repo: string) {
  return {
    fingerprint: 'c'.repeat(64),
    statement: 'fact',
    proof: 'd'.repeat(64),
    length: 3,
    source: { repo, commit, path: 'Test.antt', line: 1, licence: Licence.MIT },
  };
}

function scanOf(repo: string) {
  return { pushed, commit, files: 1, skipped: [], candidates: [candidateIn(repo)] };
}

test('checkpoints reject unsafe names, duplicate retries, broken evidence and restricted text', () => {
  const repo = 'c/d';
  const [read] = valid.pending;
  const scan = scanOf(repo);
  const candidate = candidateIn(repo);
  const restricted = { ...candidate, source: { ...candidate.source, licence: null } };
  const state = { ...valid, seen: { [repo]: scan } };

  assert.deepEqual(validateState(state), state);
  for (const changes of [
    { seen: { [repo]: { ...scan, files: 0 } } },
    { seen: { [repo]: { ...scan, pushed: '2099-01-01T00:00:00Z' } } },
    { pending: [{ ...read, failures: 3, retryAfter: '2099-01-01T00:00:00Z' }] },
    { pending: [{ ...read, failures: 1, lastAttempt: '2099-01-01T00:00:00Z' }] },
    { licenceVersion: 2 },
    { since: 'bad' },
    { baseline: ['bad'] },
    { pending: [{ repo: '../x', pushed }] },
    { pending: [read, read] },
    { seen: { 'e/f': scan } },
    { seen: { [repo]: { ...scan, commit: 'b'.repeat(40) } } },
    { seen: { [repo]: { ...scan, candidates: [{ ...candidate, proof: 'body' }] } } },
    { seen: { [repo]: { ...scan, candidates: [restricted] } } },
  ]) {
    assert.throws(() => validateState({ ...state, ...changes }));
  }
});

test('a scan cannot count conflicting locations, skipped files or more paths than it read', () => {
  const candidate = candidateIn('a/r');
  const { source } = candidate;
  const skipped = { path: source.path, reason: SkipReason.BINARY };
  const validateScan = (changes: object) =>
    validateState({ ...initial(), seen: { 'a/r': { ...scanOf('a/r'), ...changes } } });

  for (const changes of [
    { candidates: [candidate, { ...candidate, proof: 'e'.repeat(64) }] },
    { candidates: [candidate, { ...candidate, fingerprint: 'f'.repeat(64) }] },
    { files: 2, skipped: [skipped] },
    { skipped: [{ ...skipped, path: 'other.antt' }] },
    { files: 3, skipped: [skipped, skipped], candidates: [] },
    { candidates: [candidate, { ...candidate, source: { ...source, path: 'other.antt' } }] },
  ]) {
    assert.throws(() => validateScan(changes));
  }
  validateScan({ candidates: [candidate, { ...candidate, source: { ...source, line: 2 } }] });
});

test('forks at one Git location must agree on the proof, length and family', () => {
  const validateFork = (changes: object) => {
    const fork = { ...scanOf('two/r'), candidates: [{ ...candidateIn('two/r'), ...changes }] };
    return validateState({ ...initial(), seen: { 'one/r': scanOf('one/r'), 'two/r': fork } });
  };

  assert.equal(Object.keys(validateFork({}).seen).length, 2);
  for (const changes of [
    { proof: 'e'.repeat(64) },
    { length: 4 },
    { fingerprint: 'f'.repeat(64) },
  ]) {
    assert.throws(() => validateFork(changes), /Conflicting/);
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
    seen: { 'a/b': { pushed, licence: Licence.MIT }, 'other/r': { pushed: initial().since } },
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
