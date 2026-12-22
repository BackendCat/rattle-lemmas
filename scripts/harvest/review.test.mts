import assert from 'node:assert/strict';
import test from 'node:test';
import type { Queued } from './candidates.mts';
import { propose, requireComplete } from './review.mts';
import { initial, record, schedule } from './state.mts';

const source = {
  repo: 'one/repo',
  commit: '1'.repeat(40),
  path: 'Test.antt',
  line: 1,
  licence: 'MIT',
};
const prior: Queued[] = [
  {
    fingerprint: '1'.repeat(64),
    source,
    statement: 'checked',
    owners: 2,
    witnesses: [{ ...source, repo: 'two/r' }],
    proofs: ['c'.repeat(64), 'c'.repeat(64)],
    status: 'registry',
    family: 'family.1',
    target: 'test.fact',
  },
  {
    fingerprint: '2'.repeat(64),
    source: { ...source, line: 2, licence: null },
    statement: null,
    owners: 2,
    witnesses: [],
    proofs: ['a'.repeat(64)],
    status: 'link-only',
  },
];
const scan = { commit: 'a', files: 1, candidates: [], skipped: [] };

test('every committed field survives conflicting rediscovery, including nulls and reviewed rows', () => {
  const before = prior.map((row) => JSON.stringify(row));
  const changed = prior.map((row) => ({
    ...row,
    statement: row.statement ? null : 'restored',
    status: 'new' as const,
    owners: 99,
    witnesses: [],
    source: { ...row.source, licence: 'custom' },
  }));
  const candidates = changed.map(({ fingerprint, source }) => ({
    fingerprint,
    statement: 'text',
    source: { ...source, commit: 'a'.repeat(40) },
    proof: 'b'.repeat(64),
    length: 1,
  }));
  const next = propose(prior, [], changed, candidates, []);
  assert.deepEqual(
    next.rows.map((row) => JSON.stringify(row)),
    before,
  );
  assert.equal(next.witnesses.length, prior.length);
  assert.equal(next.evidence.length, prior.length);
  assert.doesNotMatch(JSON.stringify(next), /"restored"/);
  assert.doesNotMatch(JSON.stringify([next.witnesses, next.evidence]), /statement/);
  const repeated = propose(next.rows, next.witnesses, [], candidates, []);
  assert.deepEqual(repeated.witnesses, next.witnesses);
  assert.deepEqual(repeated.evidence, []);
});

test('singletons add locations only, even after a restricted family drops below threshold', () => {
  const row = { ...prior[0], statement: null, status: 'link-only' as const };
  const { fingerprint, source } = row;
  const extra = { ...source, repo: 'other/repo', licence: 'MIT' };
  const single = {
    fingerprint,
    source: extra,
    statement: 'withheld',
    proof: 'c'.repeat(64),
    length: 3,
  };
  const next = propose([row], [], [], [single, single, { ...single, source }], []);
  assert.deepEqual(next.rows, [row]);
  assert.deepEqual(next.witnesses, [{ fingerprint, source: extra, proof: 'c'.repeat(64) }]);
  assert.deepEqual(next.evidence, [
    { fingerprint, source: extra, proofSha256: single.proof, normalizedLength: 3 },
  ]);
  assert.deepEqual(propose([], [], [row], [single]).rows, [row]);
  assert.throws(() => propose([row], [], [], [{ ...single, proof: 'body' }], []), /digest/);
});

test('local review needs complete reads including additional witness paths', () => {
  const state = initial();
  const row = prior[0];
  const source = { ...row.source, repo: 'more/evidence' };
  const saved = [{ fingerprint: row.fingerprint, source, proof: 'c'.repeat(64) }];
  assert.throws(() => requireComplete(state, row, saved), /complete/);
  schedule(state, [], state.since);
  for (const { repo } of [row.source, ...row.witnesses]) {
    record(state, { repo, pushed: state.since }, scan);
  }
  assert.throws(() => requireComplete(state, row, saved), /complete/);
  record(state, { repo: source.repo, pushed: state.since }, scan);
  requireComplete(state, row, saved);
  state.seen[source.repo].skipped = [{ path: source.path, reason: 'binary' }];
  assert.throws(() => requireComplete(state, row, saved), /complete/);
});

test('a new family cannot reassign a queued or additional source, even via a fork', () => {
  const row = prior[0];
  const fingerprint = '9'.repeat(64);
  const extra = { ...row.source, repo: 'more/evidence', line: 7 };
  for (const source of [row.source, row.witnesses[0], extra, { ...extra, repo: 'fork/r' }]) {
    const candidate = {
      source,
      fingerprint,
      proof: 'c'.repeat(64),
      length: 3,
      statement: 'changed',
    };
    assert.throws(
      () =>
        propose(
          [row],
          [{ fingerprint: row.fingerprint, source: extra, proof: 'c'.repeat(64) }],
          [{ ...row, fingerprint, source }],
          [candidate],
        ),
      /Conflicting/,
    );
  }
});
