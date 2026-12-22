/**
 * Set-up and assertions that several harvest tests share.
 * @module
 */

import assert from 'node:assert/strict';
import { execFileSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import type { Scan } from './corpus.mts';

/** The scan of a repository without AnTT files or commits. */
export const EMPTY_SCAN: Readonly<Scan> = { commit: null, files: 0, skipped: [], candidates: [] };

/** A directory that is removed when the test ends. */
export function tempDir(t: TestContext, prefix: string): string {
  const directory = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

/** Requires that a child process succeeded, and returns its output. */
export function expectOk(run: SpawnSyncReturns<string>): SpawnSyncReturns<string> {
  assert.equal(run.status, 0, run.stderr);
  return run;
}

/** Commits what is staged, independently of the configuration of the user. */
export function commitStaged(cwd: string): string {
  const config = ['user.name=fixture', 'user.email=', 'commit.gpgsign=false'];
  const isolated = [...config, 'core.hooksPath=/dev/null'].flatMap((entry) => ['-c', entry]);
  execFileSync('git', [...isolated, 'commit', '--quiet', '-m', 'fixture'], { cwd });
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
}
