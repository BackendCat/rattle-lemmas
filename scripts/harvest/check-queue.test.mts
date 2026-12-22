import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { records, writeRecords } from '../../cli/catalog/jsonl.mts';
import { ROOT } from '../../cli/paths.mts';

const queue = 'data/queue.jsonl';
const proofs = 'data/queue-proofs.jsonl';

function repository(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), 'queue-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const cwd = join(directory, 'repo');
  mkdirSync(cwd);
  const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '--quiet', '--initial-branch=fixture', '--object-format=sha1');
  // Model a checkout at the tip of the remote default branch.
  git('symbolic-ref', 'refs/remotes/origin/main', 'HEAD');
  for (const path of ['package.json', 'UPSTREAM', 'cli', 'scripts', queue, proofs]) {
    cpSync(join(ROOT, path), join(cwd, path), { recursive: true });
  }
  symlinkSync(join(ROOT, 'node_modules'), join(cwd, 'node_modules'), 'dir');
  function commit(...files: string[]) {
    git('add', 'cli', 'scripts', 'package.json', 'UPSTREAM', ...files);
    git(
      '-c',
      'user.name=fixture',
      '-c',
      'user.email=',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'core.hooksPath=/dev/null',
      'commit',
      '-q',
      '-m',
      'fixture',
    );
    return git('rev-parse', 'HEAD');
  }
  function check(QUEUE_BASE?: string, path = cwd) {
    return spawnSync(process.execPath, ['--import', 'tsx', 'scripts/harvest/check-queue.mts'], {
      cwd: path,
      encoding: 'utf8',
      env: { ...process.env, QUEUE_BASE },
    });
  }
  const read = (file: string) => readFileSync(join(cwd, file), 'utf8');
  const write = (file: string, data: string) => writeFileSync(join(cwd, file), data);
  return { cwd, directory, git, commit, check, read, write };
}

test('a root commit has no parent baseline but still protects the working queue', (t) => {
  const { commit, check, write } = repository(t);
  commit(queue, proofs);
  const result = check();
  assert.equal(result.status, 0, result.stderr);
  write(queue, '');
  assert.match(check().stderr, /Changed committed rows.*HEAD/);
});

test('an all-zero push base means branch creation, an unavailable nonzero commit fails closed', (t) => {
  const { commit, check, write } = repository(t);
  commit(queue, proofs);
  const creation = check('0'.repeat(40));
  assert.equal(creation.status, 0, creation.stderr);
  assert.notEqual(check('b'.repeat(40)).status, 0);
  assert.notEqual(check('HEAD').status, 0);
  write(queue, '');
  assert.match(check('0'.repeat(40)).stderr, /Changed committed rows.*HEAD/);
});

test('the first queue can follow a commit without a queue', (t) => {
  const { commit, check } = repository(t);
  const base = commit();
  commit(queue, proofs);
  for (const revision of [base, undefined]) {
    const result = check(revision);
    assert.equal(result.status, 0, result.stderr);
  }
});

test('a depth-one checkout explains that the guard needs full history', (t) => {
  const { cwd, directory, git, commit, check } = repository(t);
  commit();
  commit(queue, proofs);
  const shallow = join(directory, 'shallow');
  git('clone', '--quiet', '--depth=1', '--no-local', '--no-tags', cwd, shallow);
  git('-C', shallow, 'symbolic-ref', 'refs/remotes/origin/main', 'HEAD');
  symlinkSync(join(ROOT, 'node_modules'), join(shallow, 'node_modules'), 'dir');
  const result = check(undefined, shallow);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /full history/i);
});

test('CI protects the committed queue prefix against HEAD, the first parent and the push base', (t) => {
  const { cwd, commit, check, read, write } = repository(t);
  const base = commit(queue, proofs);
  const original = read(queue);
  writeRecords(join(cwd, queue), [
    ...records<object>(join(cwd, queue)),
    { fingerprint: 'f'.repeat(64), witnesses: [], proofs: ['b'.repeat(64)] },
  ]);
  commit(queue);
  const result = check(base);
  assert.equal(result.status, 0, result.stderr);
  write(queue, original);
  assert.match(check(base).stderr, /Changed committed rows.*HEAD/);
  commit(queue);
  assert.match(check().stderr, /Changed committed rows/);
  write(queue, original.replace(/"owners":[0-9]+/, '"owners":0'));
  commit(queue);
  for (const revision of [base, undefined]) {
    assert.match(check(revision).stderr, /Changed committed rows/);
  }
});

test('the proof digest prefix is protected in the working copy and across commits', (t) => {
  const { cwd, commit, check, read, write } = repository(t);
  const base = commit(queue, proofs);
  const original = read(proofs);
  const [first] = records<{ proofs: string[] }>(join(cwd, proofs));
  write(proofs, original.replace(first.proofs[0], '0'.repeat(64)));
  assert.match(
    check(base).stderr,
    /Changed committed rows in data\/queue-proofs.jsonl relative to HEAD/,
  );
  commit(proofs);
  for (const revision of [base, undefined]) {
    assert.match(
      check(revision).stderr,
      new RegExp(`Changed committed rows in data/queue-proofs.jsonl relative to ${base}`),
    );
  }
});

test('the proof file can be introduced and extended without rewriting or shadowing earlier entries', (t) => {
  const { cwd, commit, check, read, write } = repository(t);
  const base = commit(queue);
  const original = read(proofs);
  commit(proofs);
  const introduced = check(base);
  assert.equal(introduced.status, 0, introduced.stderr);
  const rows = records<{ fingerprint: string; proofs: string[] }>(join(cwd, proofs));
  const extra = { fingerprint: '0'.repeat(64), proofs: ['0'.repeat(64)] };
  writeRecords(join(cwd, proofs), [...rows, extra]);
  write(
    queue,
    `${read(queue) + JSON.stringify({ fingerprint: extra.fingerprint, witnesses: [] })}\n`,
  );
  const extended = check();
  assert.equal(extended.status, 0, extended.stderr);
  for (const fingerprint of [rows[0].fingerprint, extra.fingerprint]) {
    writeRecords(join(cwd, proofs), [...rows, extra, { ...extra, fingerprint }]);
    assert.match(check().stderr, /queue-proofs.jsonl line \d+: Duplicate fingerprint/);
  }
  for (const invalid of [original.replace('{', '{ '), '']) {
    write(proofs, invalid);
    assert.match(check().stderr, /Changed committed rows in data\/queue-proofs.jsonl/);
  }
});

test('the first conversion compares both the old queue array and the old proof map', (t) => {
  const { cwd, commit, check, write, git } = repository(t);
  const old = ['data/queue.json', 'data/queue-proofs.json'];
  const row = { fingerprint: '1'.repeat(64), owners: 2, witnesses: [{}] };
  const proof = { fingerprint: row.fingerprint, proofs: ['a'.repeat(64), 'b'.repeat(64)] };
  write(old[0], JSON.stringify([row], null, 2));
  write(old[1], JSON.stringify({ [row.fingerprint]: proof.proofs }, null, 2));
  const base = commit(...old);
  git('rm', ...old);
  writeRecords(join(cwd, queue), [
    row,
    { fingerprint: '2'.repeat(64), witnesses: [], proofs: ['b'.repeat(64)] },
  ]);
  writeRecords(join(cwd, proofs), [proof]);
  commit(queue, proofs);
  const result = check(base);
  assert.equal(result.status, 0, result.stderr);
  writeRecords(join(cwd, queue), [{ ...row, owners: 1 }]);
  commit(queue);
  assert.match(check(base).stderr, new RegExp(`${queue} relative to ${base}`));
  writeRecords(join(cwd, queue), [row]);
  writeRecords(join(cwd, proofs), [{ ...proof, proofs: ['two', 'one'] }]);
  commit(queue, proofs);
  assert.match(check(base).stderr, new RegExp(`${proofs} relative to ${base}`));
});

test('CI reports leftover JSON files even when untracked', (t) => {
  const { cwd, commit, check, write } = repository(t);
  commit(queue, proofs);
  mkdirSync(join(cwd, 'data/index'));
  for (const file of [
    'data/queue.json',
    'data/queue-proofs.json',
    'data/families.json',
    'data/answers.json',
    'data/index/List.json',
  ]) {
    write(file, '[]');
    assert.ok(check().stderr.includes(`Remove obsolete ${file}`));
    rmSync(join(cwd, file));
  }
});

test('new proof records must correspond exactly to rows without inline digests', (t) => {
  const { commit, check, read, write } = repository(t);
  commit(queue, proofs);
  const original = read(proofs);
  const fingerprint = 'f'.repeat(64);
  const entry = { fingerprint, proofs: ['a'.repeat(64)] };
  const row = { fingerprint, witnesses: [] };
  const prefix = read(queue);
  function append(record: object) {
    write(proofs, `${original + JSON.stringify(record)}\n`);
    return check().status;
  }
  assert.notEqual(append(entry), 0);
  assert.notEqual(append({ fingerprint: 'not-an-id', proofs: false }), 0);
  write(queue, `${prefix + JSON.stringify({ ...row, proofs: ['b'.repeat(64)] })}\n`);
  assert.notEqual(append(entry), 0);
  write(proofs, original);
  assert.equal(check().status, 0);
  write(queue, `${prefix + JSON.stringify(row)}\n`);
  assert.notEqual(check().status, 0);
  for (const invalid of [
    false,
    [],
    ['bad'],
    ['A'.repeat(64)],
    [...entry.proofs, ...entry.proofs],
  ]) {
    assert.notEqual(append({ fingerprint, proofs: invalid }), 0);
  }
  assert.equal(append(entry), 0);
});
