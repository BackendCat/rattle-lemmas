import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, readJson } from '../../cli/paths.mts';
import type { Result } from './results.mts';

const pack = 'npm run pack-test';
const build = 'npx tsx scripts/checks/ci.mts';
const tests = 'npm test';
const criteria = [
  ['imports', 'Named imports present and accepted by AnTT', pack],
  ['examples', 'Named examples declared and accepted by AnTT', pack],
  ['applications', 'Named family applications declared and accepted by AnTT', pack],
  ['visibility', 'Public and private declarations agree with AnTT exports', build],
  ['statements', 'Installed show statements and imports match public declarations', pack],
  ['registry', 'Library statements match checked declarations', build],
  ['references', 'Public statements list exactly the definitions resolved by AnTT', build],
  [
    'aliases',
    'Indexed public aliases agree with AnTT exports, including the generated Prelude',
    build,
  ],
  ['lookups', 'Qualified and short definition queries return genuine matches', tests],
  ['complete', 'Complete definition matches rank before partial matches', tests],
  ['absence', 'Absence advice agrees with definitions and visible statements and examples', tests],
  ['planner', 'Visible ids and names rank first', tests],
  ['diagnostics', 'Checker excerpts and holes return the intended id in five (sample)', tests],
  ['sources', 'Pinned source lines declare the name with a reviewed licence', build],
  ['helpers', 'Private statements match the types extracted from pinned sources', build],
  ['setup', 'Vendored files and SeekFrom constructors match pinned extractions', build],
  ['parity', 'CLI text, JSON and MCP agree for find and show by id', pack],
  ['directions', 'Printed directions work for every answer kind', pack],
  ['docs', 'Commands from README, USING and the skill', pack],
  ['public', 'Ids, names, commands, flags, exits and fields are compatible', build],
  ['archive', 'Installed archive matches the release candidate', pack],
  ['release', 'Release commands pass only the tested archive to npm', tests],
];

function table(directory: string) {
  const lines = ['| Promise | Total | Passed | Command |', '| --- | ---: | ---: | --- |'];
  for (const [key, promise, command] of criteria) {
    const { total, passed, note } = readJson<Result>(join(directory, `${key}.json`));
    assert.equal(passed, total, promise);
    lines.push(
      '| ' +
        promise +
        (note ? ` (${note})` : '') +
        ' | ' +
        total +
        ' | ' +
        passed +
        ' | `' +
        command +
        '` |',
    );
  }
  return lines.join('\n');
}

const directory = mkdtempSync(join(tmpdir(), 'lemma-results-'));
try {
  const env = { ...process.env, LEMMA_RESULTS: directory };
  for (const [command, ...args] of [
    ['npm', 'test'],
    [process.execPath, '--import', 'tsx', 'scripts/checks/ci.mts'],
    ['npm', 'run', 'pack-test'],
  ]) {
    execFileSync(command, args, { cwd: ROOT, env, stdio: 'inherit' });
  }
  const { measurements } = await import('./eval.mts');
  const { pastedGoals } = await import('./goals.mts');
  for (const { label, ranks } of pastedGoals()) {
    measurements.push({
      label,
      first: ranks.filter((r) => r === 1).length,
      five: ranks.filter(Boolean).length,
      total: ranks.length,
    });
  }
  const quality = [
    '| Queries | First | Top five |',
    '| --- | ---: | ---: |',
    ...measurements.map(
      ({ label, first, five, total }) => `| ${label} | ${first}/${total} | ${five}/${total} |`,
    ),
  ].join('\n');
  const output = table(directory);
  console.log(`\n${output}\n\nSearch quality\n\n${quality}`);
  const file = join(ROOT, 'docs/MAINTAINING.md');
  const guide = readFileSync(file, 'utf8');
  const update = guide
    .replace(/^\| Promise \|[^\n]*(?:\n\|.*)*/m, output)
    .replace(/^\| Queries \|[^\n]*(?:\n\|.*)*/m, quality);
  assert.ok(
    update.includes(output) && update.includes(quality),
    'Missing release criteria in MAINTAINING.md',
  );
  for (const { label, first, five, total } of measurements) {
    const previous = guide.split('\n').find((line) => line.startsWith(`| ${label} |`));
    if (!previous) continue;
    const rates = [...previous.matchAll(/(\d+)\/(\d+)/g)];
    assert.equal(rates.length, 2, label);
    for (const [index, value] of [first, five].entries()) {
      const [, old, size] = rates[index];
      assert.ok(value * Number(size) >= Number(old) * total, `Search quality dropped for ${label}`);
    }
  }
  if (process.argv[2] === '--write') {
    writeFileSync(file, update);
  } else {
    assert.ok(
      guide === update,
      'Refresh release criteria with npx tsx scripts/checks/acceptance.mts --write',
    );
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
