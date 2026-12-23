/**
 * The named checks behind the acceptance table and the file each of them leaves for it.
 * @module
 */

import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const Check = {
  IMPORTS: 'imports',
  EXAMPLES: 'examples',
  FAMILY_APPLICATIONS: 'family-applications',
  VISIBILITY: 'visibility',
  STATEMENTS: 'statements',
  AS_WRITTEN: 'as-written',
  REGISTRY: 'registry',
  REFERENCES: 'references',
  ALIASES: 'aliases',
  NAMES: 'names',
  LOOKUPS: 'lookups',
  COMPLETE: 'complete',
  ABSENCE: 'absence',
  PLANNER: 'planner',
  DIAGNOSTICS: 'diagnostics',
  SOURCES: 'sources',
  HELPERS: 'helpers',
  SETUP: 'setup',
  PARITY: 'parity',
  DIRECTIONS: 'directions',
  DOCS: 'docs',
  PUBLIC: 'public',
  ARCHIVE: 'archive',
  RELEASE: 'release',
} as const;
export type Check = (typeof Check)[keyof typeof Check];

export interface Result {
  total: number;
  passed: number;
  note?: string;
}

/**
 * Each check owns one file in a fresh CI directory. Standalone checks
 * enforce the same condition without leaving state for a later run.
 */
export function record(key: Check, { total, passed, note }: Result) {
  assert.ok(Number.isSafeInteger(total) && total > 0, `${key} has no coverage`);
  assert.equal(passed, total, `${key} passed ${passed}/${total}`);
  const directory = process.env.LEMMA_RESULTS;
  if (directory) {
    writeFileSync(join(directory, `${key}.json`), JSON.stringify({ total, passed, note }), {
      flag: 'wx',
    });
  }
}
