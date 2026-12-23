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
import { readIndex } from '../../cli/catalog/read-index.mts';
import { CHECKOUT, ROOT, readJson, UPSTREAM, verifyCheckout } from '../../cli/paths.mts';
import { createSearch, installedPlanner } from '../../cli/search/search.mts';
import { checkAliases, checkNames } from '../index/compiler.mts';

const REGENERATE = 'Run npm run regenerate';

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

// The index prints a notice on the lemmas in this list and checks the statements of all others.
run(process.execPath, ['--import', 'tsx', 'scripts/checks/audit-sections.mts']);
requireCommitted('Review and commit the new list, then run npm run regenerate', [
  'data/unprintable.json',
]);

// The build below rewrites these files, so the check has to load the committed ones first.
const cards = readIndex();
const plan = installedPlanner(cards);
const search = createSearch(cards);
const aliases = readJson<Record<string, string>>(join(ROOT, 'data/index/reexports.json'));
// These modules read the checkout and rebuild the index when they load,
// so they cannot be imported before the checkout is there.
const { bindings } = await import('../index/build-index.mts');
checkAliases(bindings, aliases);
checkNames(bindings, (name) => search(plan(name)));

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
const published = readJson(join(ROOT, 'data/harvest-summary.json'));
assert.deepEqual(summary, published, `Stale data/harvest-summary.json. ${REGENERATE}`);

const areas = Object.keys(readJson<object>(join(ROOT, 'data/index/areas.json')));
const expected = new Set([
  'areas.json',
  'counts.json',
  'names.json',
  'projects.json',
  'reexports.json',
  'LEMMAS.md',
  ...areas.map((area) => `${area}.jsonl`),
]);
for (const name of readdirSync(join(ROOT, 'data/index'))) {
  if (!expected.has(name)) throw new Error(`Stale index file: ${name}`);
}

requireCommitted(REGENERATE, ['data/index', 'README.md']);
const untracked = execFileSync('git', ['ls-files', '--others', '--', 'data/index'], {
  cwd: ROOT,
  encoding: 'utf8',
});
if (untracked) throw new Error(`Untracked index files: ${untracked}`);

/** Compares files that this run has just written again with the commit. */
function requireCommitted(advice: string, paths: string[]) {
  const args = ['diff', '--stat', 'HEAD', '--', ...paths];
  const changes = execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (changes) throw new Error(`Stale generated files. ${advice}\n${changes}`);
}

function run(command: string, args: string[], cwd = ROOT) {
  execFileSync(command, args, { cwd, stdio: 'inherit' });
}
