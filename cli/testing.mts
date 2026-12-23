/**
 * What the tests of `cli/` and `scripts/` share: temporary directories, child processes and
 * connections to the MCP server.
 * @module
 */

import assert from 'node:assert/strict';
import { type SpawnSyncReturns, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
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

/** Requires that a child process succeeded, and returns its output. */
export function expectOk(run: SpawnSyncReturns<string>): SpawnSyncReturns<string> {
  assert.equal(run.status, 0, run.stderr);
  return run;
}

/**
 * Starts the MCP server of a checkout for one test.
 *
 * @param imports - Further Node arguments, for example to replace the clock.
 */
export async function connect(t: TestContext, cwd = ROOT, imports: string[] = []): Promise<Client> {
  const client = new Client({ name: 'rattle-lemmas-test', version: '1.0.0' });
  t.after(() => client.close());

  const args = ['--import', 'tsx', ...imports, 'cli/cli.mts', 'mcp'];
  await client.connect(new StdioClientTransport({ command: process.execPath, args, cwd }));
  return client;
}
