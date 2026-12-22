/**
 * What several test files share: temporary directories and runs of the command line.
 * @module
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { ROOT } from './paths.mts';

/** Creates a directory that is deleted after the test. */
export function tempDir(t: TestContext, prefix: string): string {
  const directory = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

/** Runs the command line from its sources, as a user would run the installed one. */
export function cli(...args: string[]) {
  return spawnSync(process.execPath, ['--import', 'tsx', 'cli/cli.mts', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
  });
}
