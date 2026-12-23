/**
 * Checks the committed index, library and public contract against the pinned Rattle checkout,
 * which it clones and builds first when there is none. Any difference ends it with an error.
 *
 * @example
 * ```sh
 * npx tsx scripts/checks/ci.mts
 * ```
 * @module
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { RATTLE_URL } from '../../cli/catalog/card.mts';
import { CHECKOUT, ROOT, readJson, UPSTREAM, verifyCheckout } from '../../cli/paths.mts';
import { checkAliases } from '../index/compiler.mts';

if (!/^[a-f0-9]{40}$/.test(UPSTREAM)) throw new Error('Invalid UPSTREAM revision');
if (!existsSync(CHECKOUT) && !process.env.RATTLE_UPSTREAM) {
  run('git', ['clone', '--depth', '1', '--revision', UPSTREAM, '--no-tags', RATTLE_URL, CHECKOUT]);
}
verifyCheckout();

const directory = join(CHECKOUT, 'antt');
const binaries = ['antt', 'antt-core'].map((name) => join(directory, 'target/release', name));
if (!binaries.every(existsSync)) {
  run('cargo', ['build', '--locked', '--release', '-p', 'antt', '-p', 'antt-core'], directory);
}
if (!binaries.every(existsSync)) throw new Error('Missing pinned checker binaries');

// The index leaves out the lemmas in this list, so a stale list would hide or admit them unseen.
run(process.execPath, ['--import', 'tsx', 'scripts/checks/audit-sections.mts']);
run('git', ['diff', '--exit-code', '--stat', 'HEAD', '--', 'data/unprintable.json']);

const aliases = readJson<Record<string, string>>(join(ROOT, 'data/index/reexports.json'));
// These modules read the checkout and rebuild the index when they load,
// so they cannot be imported before the checkout is there.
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
assert.deepEqual(summary, readJson(join(ROOT, 'data/harvest-summary.json')));

const areas = Object.keys(readJson<object>(join(ROOT, 'data/index/areas.json')));
const expected = new Set([
  'areas.json',
  'counts.json',
  'projects.json',
  'reexports.json',
  'LEMMAS.md',
  ...areas.map((area) => `${area}.jsonl`),
]);
for (const name of readdirSync(join(ROOT, 'data/index'))) {
  if (!expected.has(name)) throw new Error(`Stale index file: ${name}`);
}

run('git', ['diff', '--exit-code', '--stat', 'HEAD', '--', 'data/index', 'README.md']);
const untracked = execFileSync('git', ['ls-files', '--others', '--', 'data/index'], {
  cwd: ROOT,
  encoding: 'utf8',
});
if (untracked) throw new Error(`Untracked index files: ${untracked}`);

function run(command: string, args: string[], cwd = ROOT) {
  execFileSync(command, args, { cwd, stdio: 'inherit' });
}
