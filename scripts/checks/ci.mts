import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { checkout, readJson, root, upstream, verifyCheckout } from '../../cli/paths.mts';
import { checkAliases } from '../index/compiler.mts';

function run(command: string, args: string[], cwd = root) {
  execFileSync(command, args, { cwd, stdio: 'inherit' });
}

if (!/^[a-f0-9]{40}$/.test(upstream)) throw new Error('Invalid UPSTREAM revision');
if (!existsSync(checkout) && !process.env.RATTLE_UPSTREAM) {
  run('git', [
    'clone',
    '--depth',
    '1',
    '--revision',
    upstream,
    '--no-tags',
    'https://github.com/anthropics/rattle.git',
    checkout,
  ]);
}
verifyCheckout();
const directory = join(checkout, 'antt');
const binaries = ['antt', 'antt-core'].map((name) => join(directory, 'target/release', name));
if (!binaries.every(existsSync)) {
  run('cargo', ['build', '--locked', '--release', '-p', 'antt', '-p', 'antt-core'], directory);
}
if (!binaries.every(existsSync)) throw new Error('Missing pinned checker binaries');

const aliases = readJson<Record<string, string>>(join(root, 'data/index/reexports.json'));
const { bindings } = await import('../index/build-index.mts');
checkAliases(bindings, aliases);
const { checkPublic } = await import('../release/public.mts');
checkPublic();
run(process.execPath, [
  '--import',
  'tsx',
  '--test',
  'scripts/release/public.check.mts',
  'scripts/checks/specs.check.mts',
  'scripts/checks/sources.check.mts',
]);
const { summary } = await import('../harvest/numbers.mts');
assert.deepEqual(summary, readJson(join(root, 'data/harvest-summary.json')));

const areas = Object.keys(readJson<object>(join(root, 'data/index/areas.json')));
const expected = new Set([
  'areas.json',
  'counts.json',
  'projects.json',
  'reexports.json',
  'LEMMAS.md',
  ...areas.map((area) => `${area}.jsonl`),
]);
for (const name of readdirSync(join(root, 'data/index'))) {
  if (!expected.has(name)) throw new Error(`Stale index file: ${name}`);
}
run('git', ['diff', '--exit-code', '--stat', 'HEAD', '--', 'data/index', 'README.md']);
const untracked = execFileSync('git', ['ls-files', '--others', '--', 'data/index'], {
  cwd: root,
  encoding: 'utf8',
});
if (untracked) throw new Error(`Untracked index files: ${untracked}`);
