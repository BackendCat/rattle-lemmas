import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { records, writeRecords } from '../../cli/catalog/jsonl.mts';
import { ROOT } from '../../cli/paths.mts';
import { expectOk, tempDir } from '../../cli/testing.mts';
import { writeJson } from '../shared/json.mts';
import { commitStaged } from './test-support.mts';

const queue = 'data/harvest/queue.jsonl';
const proofs = 'data/harvest/queue-proofs.jsonl';
const witnesses = 'data/harvest/witnesses.json';

const digests = ['a'.repeat(64), 'b'.repeat(64)];

function family(digit: string) {
  const source = {
    repo: 'one/repo',
    path: `${digit}.antt`,
    line: 1,
    commit: 'a'.repeat(40),
    licence: null,
  };
  return {
    fingerprint: digit.repeat(64),
    owners: 2,
    statement: null,
    status: 'link-only',
    source,
    witnesses: [{ ...source, repo: 'two/repo', commit: 'b'.repeat(40) }],
  };
}

function repository(t: TestContext) {
  const directory = tempDir(t, 'queue-');
  const cwd = join(directory, 'repo');
  mkdirSync(cwd);

  const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '--quiet', '--initial-branch=fixture', '--object-format=sha1');
  // Model a checkout at the tip of the remote default branch.
  git('symbolic-ref', 'refs/remotes/origin/main', 'HEAD');
  const files = ['package.json', 'UPSTREAM', 'cli', 'scripts', 'LICENSE', 'docs/Apache-2.0.txt'];
  for (const path of [...files, queue, proofs]) {
    cpSync(join(ROOT, path), join(cwd, path), { recursive: true });
  }
  symlinkSync(join(ROOT, 'node_modules'), join(cwd, 'node_modules'), 'dir');

  writeJson(join(cwd, witnesses), []);

  function commit(...data: string[]) {
    git('add', ...files, ...data);
    return commitStaged(cwd);
  }

  function check(base?: string, checkout = cwd) {
    return spawnSync(process.execPath, ['--import', 'tsx', 'scripts/harvest/check-queue.mts'], {
      cwd: checkout,
      encoding: 'utf8',
      env: { ...process.env, QUEUE_BASE: base },
    });
  }

  const read = (file: string) => readFileSync(join(cwd, file), 'utf8');
  const write = (file: string, text: string) => writeFileSync(join(cwd, file), text);
  return { cwd, directory, git, commit, check, read, write };
}

test('a queued family needs two owners, two proofs and permission for any text', (t) => {
  const { commit, check, read, write } = repository(t);
  commit(queue, proofs);
  const original = read(queue);
  const row = { ...family('f'), proofs: digests };
  const invalid = [
    { ...row, witnesses: [], proofs: digests.slice(0, 1) },
    { ...row, owners: 3 },
    { ...row, witnesses: [{ ...row.source, repo: 'ONE/fork' }] },
    { ...row, proofs: [digests[0], digests[0]] },
    { ...row, status: 'new', statement: 'Handwritten' },
  ];
  for (const candidate of invalid) {
    write(queue, `${original}${JSON.stringify(candidate)}\n`);
    assert.match(check().stderr, /Invalid queue evidence/);
  }
});

test('a saved witness must belong to a queued family', (t) => {
  const { cwd, commit, check } = repository(t);
  commit(queue, proofs);
  const { fingerprint, source } = family('f');
  writeJson(join(cwd, witnesses), [{ fingerprint, source, proof: digests[0] }]);
  assert.match(check().stderr, /Unknown witness family/);
});

test('a root commit has no parent baseline but still protects the working queue', (t) => {
  const { commit, check, write } = repository(t);
  commit(queue, proofs);
  expectOk(check());

  write(queue, '');
  assert.match(check().stderr, /Changed committed rows.*HEAD/);
});

test('an all-zero push base means branch creation, an unavailable nonzero commit fails closed', (t) => {
  const { commit, check, write } = repository(t);
  commit(queue, proofs);
  expectOk(check('0'.repeat(40)));
  assert.notEqual(check('b'.repeat(40)).status, 0);
  assert.notEqual(check('HEAD').status, 0);

  write(queue, '');
  assert.match(check('0'.repeat(40)).stderr, /Changed committed rows.*HEAD/);
});

test('the first queue can follow a commit without a queue', (t) => {
  const { commit, check } = repository(t);
  const base = commit();
  commit(queue, proofs);

  expectOk(check(base));
  expectOk(check());
});

test('a depth-one checkout explains that the guard needs full history', (t) => {
  const { cwd, directory, git, commit, check } = repository(t);
  commit();
  commit(queue, proofs);
  const shallow = join(directory, 'shallow');
  git('clone', '--quiet', '--depth=1', '--no-local', '--no-tags', cwd, shallow);
  git('-C', shallow, 'symbolic-ref', 'refs/remotes/origin/main', 'HEAD');
  symlinkSync(join(ROOT, 'node_modules'), join(shallow, 'node_modules'), 'dir');

  const refused = check(undefined, shallow);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /full history/i);
});

test('CI protects the committed queue prefix against HEAD, the first parent and the push base', (t) => {
  const { cwd, commit, check, read, write } = repository(t);
  const base = commit(queue, proofs);
  const original = read(queue);

  writeRecords(join(cwd, queue), [
    ...records<object>(join(cwd, queue)),
    { ...family('f'), proofs: digests },
  ]);
  commit(queue);
  expectOk(check(base));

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
    /Changed committed rows in data\/harvest\/queue-proofs.jsonl relative to HEAD/,
  );

  commit(proofs);
  for (const revision of [base, undefined]) {
    assert.match(
      check(revision).stderr,
      new RegExp(`Changed committed rows in data/harvest/queue-proofs.jsonl relative to ${base}`),
    );
  }
});

test('the proof file can be introduced and extended without rewriting or shadowing earlier entries', (t) => {
  const { cwd, commit, check, read, write } = repository(t);
  const base = commit(queue);
  const original = read(proofs);

  commit(proofs);
  expectOk(check(base));

  const rows = records<{ fingerprint: string; proofs: string[] }>(join(cwd, proofs));
  const extra = { fingerprint: '0'.repeat(64), proofs: digests };
  writeRecords(join(cwd, proofs), [...rows, extra]);
  const extraRow = family('0');
  write(queue, `${read(queue)}${JSON.stringify(extraRow)}\n`);
  expectOk(check());

  for (const fingerprint of [rows[0].fingerprint, extra.fingerprint]) {
    writeRecords(join(cwd, proofs), [...rows, extra, { ...extra, fingerprint }]);
    assert.match(check().stderr, /queue-proofs.jsonl line \d+: Duplicate fingerprint/);
  }

  for (const invalid of [original.replace('{', '{ '), '']) {
    write(proofs, invalid);
    assert.match(check().stderr, /Changed committed rows in data\/harvest\/queue-proofs.jsonl/);
  }
});

function extraWitnesses(cwd: string) {
  const [row] = records<ReturnType<typeof family>>(join(cwd, queue));
  return ['a', 'b'].map((digit) => ({
    fingerprint: row.fingerprint,
    source: { ...row.source, repo: `${digit}/extra`, commit: digit.repeat(40) },
    proof: digit.repeat(64),
  }));
}

test('committed extra witnesses stay as they are, and new ones may follow them', (t) => {
  const { cwd, commit, check, write } = repository(t);
  const [first, second] = extraWitnesses(cwd);
  writeJson(join(cwd, witnesses), [first]);
  const base = commit(queue, proofs, witnesses);

  writeJson(join(cwd, witnesses), [first, second]);
  expectOk(check(base));

  write(witnesses, '[]\n');
  assert.match(check(base).stderr, /Changed committed rows in data\/harvest\/witnesses.json/);

  writeJson(join(cwd, witnesses), [second, first]);
  commit(witnesses);
  for (const revision of [base, undefined]) {
    assert.match(
      check(revision).stderr,
      new RegExp(`Changed committed rows in data/harvest/witnesses.json relative to ${base}`),
    );
  }
});

test('rows committed before the files moved are still protected', (t) => {
  const { cwd, commit, check, read, write, git } = repository(t);
  const moves = [
    ['data/queue.jsonl', queue],
    ['data/queue-proofs.jsonl', proofs],
    ['data/harvest-witnesses.json', witnesses],
  ];
  writeJson(join(cwd, witnesses), extraWitnesses(cwd));
  for (const [old, path] of moves) {
    write(old, read(path));
  }

  const base = commit(...moves.map(([old]) => old));
  git('rm', '--quiet', ...moves.map(([old]) => old));
  commit(queue, proofs, witnesses);
  expectOk(check(base));

  for (const [, path] of moves) {
    const text = read(path);
    const edited = text.replace(/[0-9a-f]{64}/, '0'.repeat(64));
    const shortened = path === witnesses ? '[]\n' : text.slice(text.indexOf('\n') + 1);
    for (const changed of [edited, shortened]) {
      write(path, changed);
      commit(path);
      assert.match(check(base).stderr, new RegExp(`rows in ${path} relative to ${base}`));
    }
    write(path, text);
    commit(path);
  }
});

test('the first conversion compares both the old queue array and the old proof map', (t) => {
  const { cwd, commit, check, write, git } = repository(t);
  const old = ['data/queue.json', 'data/queue-proofs.json'];
  const row = family('1');
  const proof = { fingerprint: row.fingerprint, proofs: ['a'.repeat(64), 'b'.repeat(64)] };
  write(old[0], JSON.stringify([row], null, 2));
  write(old[1], JSON.stringify({ [row.fingerprint]: proof.proofs }, null, 2));
  const base = commit(...old);

  git('rm', ...old);
  writeRecords(join(cwd, queue), [
    row,
    { ...family('2'), proofs: digests },
  ]);
  writeRecords(join(cwd, proofs), [proof]);
  commit(queue, proofs);
  expectOk(check(base));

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
  const originalProofs = read(proofs);
  const originalQueue = read(queue);

  const row = family('f');
  const entry = { fingerprint: row.fingerprint, proofs: digests };

  function checkWithEntry(added: object) {
    write(proofs, `${originalProofs}${JSON.stringify(added)}\n`);
    return check();
  }

  assert.notEqual(checkWithEntry(entry).status, 0);
  assert.notEqual(checkWithEntry({ fingerprint: 'not-an-id', proofs: false }).status, 0);

  const inlineRow = { ...row, proofs: digests };
  write(queue, `${originalQueue}${JSON.stringify(inlineRow)}\n`);
  assert.notEqual(checkWithEntry(entry).status, 0);

  write(proofs, originalProofs);
  expectOk(check());

  write(queue, `${originalQueue}${JSON.stringify(row)}\n`);
  assert.notEqual(check().status, 0);

  for (const invalid of [
    false,
    [],
    ['bad', digests[1]],
    ['A'.repeat(64), digests[1]],
    [...entry.proofs, ...entry.proofs],
  ]) {
    assert.notEqual(checkWithEntry({ fingerprint: row.fingerprint, proofs: invalid }).status, 0);
  }

  expectOk(checkWithEntry(entry));
});
