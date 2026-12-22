import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { root } from "./paths.mts";

const queue = "data/queue.json";
const proofs = "data/queue-proofs.json";

function repository(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "queue-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const cwd = join(directory, "repo");
  mkdirSync(cwd);
  const git = (...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  git("init", "--quiet", "--initial-branch=fixture", "--object-format=sha1");
  // Model a checkout at the tip of the remote default branch.
  git("symbolic-ref", "refs/remotes/origin/main", "HEAD");
  for (const file of ["package.json", "UPSTREAM", "tools/check-queue.mts", "tools/append-only.mts", "tools/paths.mts",
    queue, proofs]) cpSync(join(root, file), join(cwd, file));
  symlinkSync(join(root, "node_modules"), join(cwd, "node_modules"), "dir");
  function commit(...files: string[]) {
    git("add", "tools", "package.json", "UPSTREAM", ...files);
    git("-c", "user.name=fixture", "-c", "user.email=", "-c", "commit.gpgsign=false",
      "-c", "core.hooksPath=/dev/null", "commit", "-q", "-m", "fixture");
    return git("rev-parse", "HEAD");
  }
  function check(QUEUE_BASE?: string, path = cwd) {
    return spawnSync(process.execPath, ["--import", "tsx", "tools/check-queue.mts"], {
      cwd: path, encoding: "utf8", env: { ...process.env, QUEUE_BASE },
    });
  }
  const read = (file: string) => readFileSync(join(cwd, file), "utf8");
  const write = (file: string, data: string) => writeFileSync(join(cwd, file), data);
  return { cwd, directory, git, commit, check, read, write };
}

test("a root commit has no parent baseline but still protects the working queue", t => {
  const { commit, check, write } = repository(t);
  commit(queue, proofs);
  const result = check();
  assert.equal(result.status, 0, result.stderr);
  write(queue, "[]");
  assert.match(check().stderr, /Changed committed rows.*HEAD/);
});

test("an all-zero push base means branch creation, an unavailable nonzero commit fails closed", t => {
  const { commit, check, write } = repository(t);
  commit(queue, proofs);
  const creation = check("0".repeat(40));
  assert.equal(creation.status, 0, creation.stderr);
  assert.notEqual(check("b".repeat(40)).status, 0);
  assert.notEqual(check("HEAD").status, 0);
  write(queue, "[]");
  assert.match(check("0".repeat(40)).stderr, /Changed committed rows.*HEAD/);
});

test("the first queue can follow a commit without a queue", t => {
  const { commit, check } = repository(t);
  const base = commit();
  commit(queue, proofs);
  for (const revision of [base, undefined]) {
    const result = check(revision);
    assert.equal(result.status, 0, result.stderr);
  }
});

test("a depth-one checkout explains that the guard needs full history", t => {
  const { cwd, directory, git, commit, check } = repository(t);
  commit();
  commit(queue, proofs);
  const shallow = join(directory, "shallow");
  git("clone", "--quiet", "--depth=1", "--no-local", "--no-tags", cwd, shallow);
  git("-C", shallow, "symbolic-ref", "refs/remotes/origin/main", "HEAD");
  symlinkSync(join(root, "node_modules"), join(shallow, "node_modules"), "dir");
  const result = check(undefined, shallow);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /full history/i);
});

test("CI protects the committed queue prefix against HEAD, the first parent and the push base", t => {
  const { commit, check, read, write } = repository(t);
  const base = commit(queue, proofs);
  const original = read(queue);
  const appended = original.trimEnd().slice(0, -1) + ',{"fingerprint":"extra"}]';
  write(queue, appended);
  commit(queue);
  const result = check(base);
  assert.equal(result.status, 0, result.stderr);
  write(queue, original);
  assert.match(check(base).stderr, /Changed committed rows.*HEAD/);
  commit(queue);
  assert.match(check().stderr, /Changed committed rows/);
  write(queue, original.replace(/"owners": [0-9]+/, '"owners": 1'));
  commit(queue);
  for (const revision of [base, undefined]) assert.match(check(revision).stderr, /Changed committed rows/);
});

test("the proof digest prefix is protected in the working copy and across commits", t => {
  const { commit, check, read, write } = repository(t);
  const base = commit(queue, proofs);
  const original = read(proofs);
  const [first] = Object.values<string[]>(JSON.parse(original));
  write(proofs, original.replace(first[0], "0".repeat(64)));
  assert.match(check(base).stderr, /Changed committed rows in data\/queue-proofs.json relative to HEAD/);
  commit(proofs);
  for (const revision of [base, undefined]) {
    assert.match(check(revision).stderr, new RegExp("Changed committed rows in data/queue-proofs.json relative to " + base));
  }
});

test("the proof file can be introduced and extended without rewriting or shadowing earlier entries", t => {
  const { commit, check, read, write } = repository(t);
  const base = commit(queue);
  const original = read(proofs);
  commit(proofs);
  const introduced = check(base);
  assert.equal(introduced.status, 0, introduced.stderr);
  const append = (key: string) => original.trimEnd().slice(0, -1) + ',\n  "' + key + '": ["' + "0".repeat(64) + '"]\n}\n';
  write(proofs, append("0".repeat(64)));
  const extended = check();
  assert.equal(extended.status, 0, extended.stderr);
  for (const invalid of [append(Object.keys(JSON.parse(original))[0]), original.replace("{", "{ "), "{}"]) {
    write(proofs, invalid);
    assert.match(check().stderr, /Changed committed rows in data\/queue-proofs.json/);
  }
});
