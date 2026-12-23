/**
 * Runs every check of a release, prints the table of promises with the search quality, and
 * compares both with the ones published in `docs/MAINTAINING.md`. Exits with an error when a
 * check fails, the quality drops or the published tables are out of date.
 *
 * `--write` puts the new tables into `docs/MAINTAINING.md`.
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
import { ROOT, readJson } from '../../cli/paths.mts';
import { pastedGoals } from '../checks/goals.mts';
import type { Measurement } from '../checks/ranks.mts';
import { Check, type Result } from '../shared/results.mts';

const PACK = 'npm run pack-test';
const BUILD = 'npx tsx scripts/release/ci.mts';
const TESTS = 'npm test';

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
  const updated = published
    .replace(/^\| Promise \|[^\n]*(?:\n\|.*)*/m, promises)
    .replace(/^\| Queries \|[^\n]*(?:\n\|.*)*/m, quality);
  assert.ok(
    updated.includes(promises) && updated.includes(quality),
    'Missing release criteria in MAINTAINING.md',
  );
  requireQuality(measurements, published);

  if (process.argv[2] === '--write') {
    writeFileSync(file, updated);
  } else {
    assert.ok(
      published === updated,
      'Refresh release criteria with npx tsx scripts/release/acceptance.mts --write',
    );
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
  const rows = measurements.map(
    ({ label, first, five, total, sharing }) =>
      `| ${label} | ${first}/${total} | ${five}/${total} | ${sharing || ''} |`,
  );
  return [
    '| Queries | First | Top five | Lemmas that share a query |',
    '| --- | ---: | ---: | ---: |',
    ...rows,
  ].join('\n');
}

/** Compares shares, not counts, because the number of queries grows with the index. */
function requireQuality(measurements: Measurement[], published: string) {
  const lines = published.split('\n');
  for (const { label, first, five, total } of measurements) {
    const row = lines.find((line) => line.startsWith(`| ${label} |`));
    if (!row) continue;

    const rates = [...row.matchAll(/(\d+)\/(\d+)/g)];
    assert.equal(rates.length, 2, label);
    for (const [index, hits] of [first, five].entries()) {
      const [, oldHits, oldTotal] = rates[index].map(Number);
      const isKept = hits * oldTotal >= oldHits * total;
      assert.ok(isKept, `Search quality dropped for ${label}`);
    }
  }
}
