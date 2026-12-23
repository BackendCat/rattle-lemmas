/**
 * The fixtures that only the harvest tests share. Everything else is in `cli/testing.mts`.
 * @module
 */

import { execFileSync } from 'node:child_process';
import type { Scan } from './corpus.mts';

/** The scan of a repository without AnTT files or commits. */
export const EMPTY_SCAN: Readonly<Scan> = { commit: null, files: 0, skipped: [], candidates: [] };

/** Commits what is staged, independently of the configuration of the user. */
export function commitStaged(cwd: string): string {
  const config = ['user.name=fixture', 'user.email=', 'commit.gpgsign=false'];
  const isolated = [...config, 'core.hooksPath=/dev/null'].flatMap((entry) => ['-c', entry]);
  execFileSync('git', [...isolated, 'commit', '--quiet', '-m', 'fixture'], { cwd });
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
}
