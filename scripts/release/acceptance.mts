/**
 * Runs every check of a release, prints the table of promises with the search quality, and
 * compares both with the ones published in `docs/MAINTAINING.md`. Exits with an error when a
 * check fails, a lemma that search found before is lost or the published tables are out of date.
 *
 * `--write` puts the new tables into `docs/MAINTAINING.md` and records in
 * `data/search/misses.jsonl` what search does not find.
 *
 * @example
 * ```sh
 * npx tsx scripts/release/acceptance.mts --write
 * ```
 * @module
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { records, writeRecords } from '../../cli/catalog/jsonl.mts';
import { ROOT, readJson } from '../../cli/paths.mts';
import { pastedGoals } from '../checks/goals.mts';
import { lostSince, type Measurement, type MissRecord, recordMisses } from '../checks/ranks.mts';
import { Check, type Result } from '../shared/results.mts';

const PACK = 'npm run pack-test';
const BUILD = 'npx tsx scripts/release/ci.mts';
const TESTS = 'npm test';

const WRITE = 'npx tsx scripts/release/acceptance.mts --write';
const MISSES_FILE = join(ROOT, 'data/search/misses.jsonl');
const MAX_LISTED = 20;

type Criterion = [promise: string, command: string];

const CRITERIA: Record<Check, Criterion> = {
  [Check.IMPORTS]: ['Named imports present and accepted by AnTT', PACK],
  [Check.EXAMPLES]: ['Named examples declared and accepted by AnTT', PACK],
  [Check.FAMILY_APPLICATIONS]: ['Named family applications declared and accepted by AnTT', PACK],
  [Check.VISIBILITY]: ['Public and private declarations agree with AnTT exports', BUILD],
  [Check.STATEMENTS]: ['Installed show statements and imports match public declarations', PACK],
  [Check.AS_WRITTEN]: [
    'Statements that only their section can state are shown as written, with a notice',
    BUILD,
  ],
  [Check.REGISTRY]: ['Library statements match checked declarations', BUILD],
  [Check.REFERENCES]: ['Public statements list exactly the definitions resolved by AnTT', BUILD],
  [Check.ALIASES]: [
    'Indexed public aliases agree with AnTT exports, including the generated Prelude',
    BUILD,
  ],
  [Check.NAMES]: ['Every public declaration of the pinned Rattle is answered by name', BUILD],
  [Check.LOOKUPS]: ['Qualified and short definition queries return genuine matches', TESTS],
  [Check.COMPLETE]: ['Complete definition matches rank before partial matches', TESTS],
  [Check.ABSENCE]: [
    'Absence advice agrees with definitions and visible statements and examples',
    TESTS,
  ],
  [Check.PLANNER]: ['Visible ids and names rank first', TESTS],
  [Check.DIAGNOSTICS]: [
    'Checker excerpts and holes return the intended id in five (sample)',
    TESTS,
  ],
  [Check.SOURCES]: ['Pinned source lines declare the name with a reviewed licence', BUILD],
  [Check.HELPERS]: ['Private statements match the types extracted from pinned sources', BUILD],
  [Check.SETUP]: ['Vendored files and SeekFrom constructors match pinned extractions', BUILD],
  [Check.PARITY]: ['CLI text, JSON and MCP agree for find and show by id', PACK],
  [Check.DIRECTIONS]: ['Printed directions work for every answer kind', PACK],
  [Check.DOCS]: ['Commands from README, USING and the skill', PACK],
  [Check.PUBLIC]: ['Ids, names, commands, flags, exits and fields are compatible', BUILD],
  [Check.ARCHIVE]: ['Installed archive matches the release candidate', PACK],
  [Check.RELEASE]: ['Release commands pass only the tested archive to npm', TESTS],
};

const results = mkdtempSync(join(tmpdir(), 'lemma-results-'));
try {
  runSuites(results);
  // Loading this module reads the whole index, which the suites have to check first.
  const { evaluateAll } = await import('../checks/eval.mts');
  const measurements = [...evaluateAll(), ...pastedGoals()];

  const promises = promiseTable(results);
  const quality = qualityTable(measurements);
  console.log(`\n${promises}\n\nSearch quality\n\n${quality}`);

  const file = join(ROOT, 'docs/MAINTAINING.md');
  const published = readFileSync(file, 'utf8');
  const misses = recordMisses(measurements);
  const updated = published
    .replace(/^\| Promise \|[^\n]*(?:\n\|.*)*/m, promises)
    .replace(/^\| Queries \|[^\n]*(?:\n\|.*)*/m, quality);
  assert.ok(
    updated.includes(promises) && updated.includes(quality),
    'Missing release criteria in MAINTAINING.md',
  );

  if (process.argv[2] === '--write') {
    writeFileSync(file, updated);
    writeRecords(MISSES_FILE, misses);
  } else {
    const recorded = records<MissRecord>(MISSES_FILE, { unique: 'id' });
    requireNothingLost(recorded, misses);
    const isCurrent = published === updated && isDeepStrictEqual(recorded, misses);
    assert.ok(isCurrent, `Refresh release criteria with ${WRITE}`);
  }
} finally {
  rmSync(results, { recursive: true, force: true });
}

function runSuites(directory: string) {
  const env = { ...process.env, LEMMA_RESULTS: directory };
  for (const [command, ...args] of [
    ['npm', 'test'],
    [process.execPath, '--import', 'tsx', 'scripts/release/ci.mts'],
    ['npm', 'run', 'pack-test'],
  ]) {
    execFileSync(command, args, { cwd: ROOT, env, stdio: 'inherit' });
  }
}

/** Fails on a check that left no result, because its file is missing. */
function promiseTable(directory: string): string {
  const lines = ['| Promise | Total | Passed | Command |', '| --- | ---: | ---: | --- |'];
  for (const [key, [promise, command]] of Object.entries(CRITERIA)) {
    const { total, passed, note } = readJson<Result>(join(directory, `${key}.json`));
    assert.equal(passed, total, promise);
    const label = note ? `${promise} (${note})` : promise;
    lines.push(`| ${label} | ${total} | ${passed} | \`${command}\` |`);
  }
  return lines.join('\n');
}

function qualityTable(measurements: Measurement[]): string {
  const rows = measurements.map(({ label, outcomes, sharing }) => {
    const total = outcomes.length;
    const first = outcomes.filter(({ isFirst }) => isFirst).length;
    const five = outcomes.filter(({ isInFive }) => isInFive).length;
    return `| ${label} | ${first}/${total} | ${five}/${total} | ${sharing || ''} |`;
  });
  return [
    '| Queries | First | Top five | Lemmas that share a query |',
    '| --- | ---: | ---: | ---: |',
    ...rows,
  ].join('\n');
}

/** Fails when a query that found its lemma at the last record no longer does. */
function requireNothingLost(recorded: MissRecord[], current: MissRecord[]) {
  const recordedIds = new Set(recorded.map(({ id }) => id));
  const added = current.filter(({ id }) => !recordedIds.has(id));
  const missed = added.filter(({ misses }) => misses.length > 0);
  console.log(
    `\n${added.length} queries are new since the last record, ${missed.length} with a miss`,
  );

  const lost = lostSince(recorded, current);
  if (lost.length === 0) return;

  const lines = lost.slice(0, MAX_LISTED).map(({ id, misses }) => `  ${id}: ${misses.join('; ')}`);
  if (lost.length > MAX_LISTED) {
    lines.push(`  and ${lost.length - MAX_LISTED} more`);
  }
  throw new Error(
    `Search no longer finds ${lost.length} that it found before:\n${lines.join('\n')}\n` +
      `If that is intended, record the new state with ${WRITE}`,
  );
}
