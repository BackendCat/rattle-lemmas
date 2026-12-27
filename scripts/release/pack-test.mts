/**
 * Packs the package, installs the archive in an empty project and uses it there as a reader of
 * the documentation would: the CLI, the MCP server, the printed steps and the printed files.
 * Damages the installed index at the end, to see the errors.
 *
 * Writes the tested archive to the file named by `PACK_TEST_OUTPUT`, when it is set.
 *
 * @example
 * ```sh
 * npx tsx scripts/release/pack-test.mts
 * ```
 * @module
 */

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { Licence } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { ExitCode } from '../../cli/commands/options.mts';
import { ToolName } from '../../cli/mcp/server.mts';
import { CHECKOUT, ROOT, readJson, UPSTREAM } from '../../cli/paths.mts';
import { MatchLabel } from '../../cli/search/result.mts';
import type { Guide } from '../../cli/show/show.mts';
import { auditInstalled } from '../checks/audit-consumers.mts';
import { literalConsumers } from '../checks/literal.mts';
import { checkParity } from '../checks/parity.mts';
import { readRetirements } from '../harvest/review.mts';
import { reviewedId } from '../harvest/reviewed-families.mts';
import { ANTT, STANDARD_MOUNTS } from '../shared/antt.mts';
import { Check, record } from '../shared/results.mts';
import { checkReleasePins } from './release-pins.mts';

const SWAP_ID = reviewedId('slice.drop_take_swap');
const DROP_ID = reviewedId('elem.at_dropped');

const cwd = mkdtempSync(join(tmpdir(), 'rattle-lemmas-pack-'));
const bin = join(cwd, 'node_modules/.bin/rattle-lemmas');
const installed = join(cwd, 'node_modules/rattle-lemmas');
const client = new Client({ name: 'pack-test', version: '1' });

try {
  console.log('Testing tarball in', cwd);
  const archives = packAndInstall();
  const [tarball] = archives;
  checkShippedFiles();
  checkStandaloneSources();
  checkCommandLine();
  checkFinds();

  await client.connect(new StdioClientTransport({ command: bin, args: ['mcp'], cwd }));
  const guides = await checkPrintedDirections(tarball);
  await checkSources();
  const guide = await checkInstallSteps(guides);
  await checkExamples();
  checkGeneratedCore(guide.project.mounts);

  checkDamagedCards();
  checkDamagedFile();
  const archive = checkArchive(tarball);
  const tested = archives.filter((name) => name === tarball);
  record(Check.ARCHIVE, { total: archives.length, passed: tested.length });
  if (process.env.PACK_TEST_OUTPUT) {
    writeFileSync(process.env.PACK_TEST_OUTPUT, archive);
  }
  console.log('Installed CLI and MCP tools passed');
} finally {
  await client.close();
  rmSync(cwd, { recursive: true, force: true });
}

/** Returns the archives that `npm pack` wrote. The first one is installed. */
function packAndInstall(): string[] {
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  // The build has to remove what an earlier one left behind.
  writeFileSync(join(ROOT, 'dist/stale.mjs'), '');
  execFileSync('npm', ['pack', '--pack-destination', cwd, '--loglevel=error'], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  const archives = readdirSync(cwd).filter((name) => name.endsWith('.tgz'));
  const flags = ['--package-lock=true', '--omit=dev', '--no-audit', '--no-fund'];
  writeFileSync(join(cwd, 'package.json'), '{}\n');
  execFileSync('npm', ['install', ...flags, '--prefer-offline', join(cwd, archives[0])], {
    cwd,
    stdio: 'inherit',
  });
  return archives;
}

function checkShippedFiles() {
  checkReleasePins(installed);
  assert.ok(!existsSync(join(installed, 'docs/banner.png')));
  assert.ok(!existsSync(join(installed, 'data/README.md')));
  assert.ok(!existsSync(join(installed, 'dist/stale.mjs')), 'stale build output in package');

  const shipped = [
    ...filesUnder('src'),
    ...filesUnder('skill'),
    'docs/Apache-2.0.txt',
    'docs/USING.md',
    'docs/PHRASES.md',
    'docs/guarantees.md',
    'docs/MIT-notices.txt',
    'LICENSE',
    'NOTICE',
    'README.md',
  ];
  for (const file of shipped) {
    assert.deepEqual(readFileSync(join(installed, file)), readFileSync(join(ROOT, file)));
  }
}

function filesUnder(directory: string): string[] {
  return readdirSync(join(ROOT, directory), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)));
}

/** Mirror the public index. Only the root std and native mounts are rewritten. */
function checkStandaloneSources() {
  const standalone = join(cwd, 'standalone');
  cpSync(join(installed, 'src'), join(standalone, 'src'), { recursive: true });
  const config = readJson<{ mounts: Record<string, string> }>(join(installed, 'antt-project.json'));
  Object.assign(config.mounts, STANDARD_MOUNTS);
  writeFileSync(join(standalone, 'antt-project.json'), JSON.stringify(config));
  checkWithCache(standalone, join(cwd, 'antt-cache'));
}

function checkWithCache(directory: string, cache: string) {
  execFileSync(ANTT, ['check', 'src'], {
    cwd: directory,
    stdio: 'inherit',
    env: { ...process.env, ANTT_CACHE_DIR: cache },
  });
}

function checkCommandLine() {
  const help = run('help');
  assert.equal(run('-h'), help);
  assert.equal(run('--help'), help);
  assert.equal(run('--version').trim(), help.split('\n')[0]);
  assert.equal(attempt('find', '--as', 'name', '--', '--help').status, ExitCode.NOTHING_FOUND);

  for (const args of [
    [''],
    ['unknown'],
    ['setup'],
    ['setup', 'missing'],
    ['find', '--limit'],
    ['show', 'invalid.id'],
  ]) {
    const refused = attempt(...args);
    assert.equal(refused.status, ExitCode.WRONG_INPUT, refused.stderr);
    assert.doesNotMatch(refused.stderr, /\bat |ERR_|node:|file:\/\//);
  }

  const internalImport = 'import "rattle-lemmas/dist/catalog/read-index.mjs"';
  const sealed = spawnSync(process.execPath, ['--input-type=module', '-e', internalImport], {
    cwd,
    encoding: 'utf8',
  });
  assert.match(sealed.stderr, /ERR_PACKAGE_PATH_NOT_EXPORTED/);
}

/** Runs a command that has to succeed. */
function run(...args: string[]): string {
  return execFileSync(bin, args, { cwd, encoding: 'utf8' });
}

/** Runs a command that may fail. */
function attempt(...args: string[]) {
  return spawnSync(bin, args, { cwd, encoding: 'utf8' });
}

function checkFinds() {
  const goal = '(t : Bool) → (t ≡ true) ⊎ (t ≡ false)';
  assert.equal(find(goal).match, MatchLabel.SIMILAR);
  assert.equal(find('length', 'take').id, 'native.List.take-length');
  assert.equal(find('--as', 'uses', 'length,take').id, 'native.List.take-length');
  assert.equal(find('--as', 'name', 'length-take').id, 'native.List.length-take');

  const outside = join(cwd, 'empty');
  mkdirSync(outside);
  const text = execFileSync(bin, ['find', SWAP_ID], { cwd: outside, encoding: 'utf8' });
  assert.ok(text.includes(importLine(SWAP_ID)));

  // Reading the index leaves out the answers of retired families.
  const tactic = readAllCards().find((card) => card.id === 'tactic.and-right')!;
  if (readRetirements().some((row) => row.fingerprint === tactic.fingerprint)) {
    const reply = JSON.parse(attempt('find', '--json', tactic.id).stdout);
    assert.deepEqual(reply.results, []);
  } else {
    const statement = '(a b : Bool) -> a && b = true -> b = true';
    assert.equal(find('--as', 'goal', statement).id, tactic.id);
  }
}

/** The first result of a search. */
function find(...args: string[]) {
  return JSON.parse(run('find', '--json', ...args)).results[0];
}

function importLine(id: string): string {
  const dot = id.lastIndexOf('.');
  return `from ${id.slice(0, dot)} use ${id.slice(dot + 1)}`;
}

/** Returns the installed guide of every id. */
async function checkPrintedDirections(tarball: string): Promise<Map<string, Guide>> {
  const { kinds, total, passed, guides } = await checkParity(installed, client);
  record(Check.PARITY, { total, passed });

  const { directions, docs } = await literalConsumers(cwd, tarball, kinds);
  record(Check.DIRECTIONS, directions);
  record(Check.DOCS, { ...docs, note: `sample of ${docs.total}` });
  return guides;
}

async function checkSources() {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [ToolName.FIND, ToolName.SHOW]);

  const [cubical] = (await show('std.Quot.FinMap.update_same')).sources;
  assert.equal(cubical.path, 'antt/third_party/cubical/lib/src/Quot/FinMap.antt');
  assert.equal(cubical.line, 54);
  assert.equal(cubical.licence, Licence.MIT);
  const [lean] = (await show('std.List.append_inj')).sources;
  assert.equal(lean.path, 'antt/third_party/lean4/lib/src/List.antt');
}

async function show(id: string): Promise<Guide> {
  const response = await client.callTool({ name: ToolName.SHOW, arguments: { id } });
  const guide = CallToolResultSchema.parse(response).structuredContent;
  assert.ok(guide?.project && typeof guide.project === 'object', id);
  assert.ok(Array.isArray(guide.steps) && Array.isArray(guide.examples), id);
  return guide as unknown as Guide;
}

/** Follows the steps of a guide, which make the project that the later checks use. */
async function checkInstallSteps(guides: Map<string, Guide>): Promise<Guide> {
  const guide = await show(SWAP_ID);
  assert.deepEqual(JSON.parse(run('show', '--json', SWAP_ID)), guide);
  assert.deepEqual(guide.imports, [importLine(SWAP_ID)]);

  const { version } = readJson<{ version: string }>(join(installed, 'package.json'));
  const [install, clone, setup] = guide.steps;
  assert.equal(install, `npm install rattle-lemmas@${version}`);
  assert.ok(clone.includes(UPSTREAM));
  assert.equal(setup, 'npx -y rattle-lemmas setup rattle');

  // Stands in for the clone step, which would download the checkout again.
  symlinkSync(CHECKOUT, join(cwd, 'rattle'), 'dir');
  execFileSync('sh', ['-c', setup], { cwd });
  auditInstalled(cwd, guides);

  const { mounts } = guide.project;
  assert.equal(mounts.rattle_lemmas, 'node_modules/rattle-lemmas');
  for (const mount of Object.values(mounts)) {
    assert.ok(existsSync(join(cwd, mount)), mount);
  }
  mkdirSync(join(cwd, 'src'));
  checkConsumer(guide, guide.imports.join('\n'));
  return guide;
}

/** Checks a file in the project that the guide prints. */
function checkConsumer({ project }: Guide, source: string) {
  writeProject({ name: 'consumer', ...project });
  writeFileSync(join(cwd, 'src/Lib.antt'), `${source}\n`);
  checkWithCache(cwd, mkdtempSync(join(cwd, 'consumer-cache-')));
}

function writeProject(project: object, directory = cwd) {
  writeFileSync(join(directory, 'antt-project.json'), JSON.stringify(project));
}

async function checkExamples() {
  for (const [id, name] of [
    [DROP_ID, 'drop_get'],
    ['native.List.replicate-append-replicate', 'replicate_snoc'],
    ['tactic.and-right', 'and-right'],
    ['tactic.not_true', 'not_true'],
    ['tactic.then_equal', 'then_equal'],
  ]) {
    const guide = await show(id);
    const example = guide.examples.find((text) => text.includes(`\n${name} `));
    assert.ok(example, name);
    checkConsumer(guide, example);
  }

  const drop = await show(DROP_ID);
  assert.deepEqual(drop.imports, [importLine(DROP_ID)]);
  const bitTest = importLine(reviewedId('bits.bit-test'));
  checkConsumer(drop, `${drop.imports.join('\n')}\n${bitTest}`);
}

/** Checks the last consumer again, over a library made for generated Rattle code. */
function checkGeneratedCore(mounts: Record<string, string>) {
  const core = join(cwd, 'core');
  cpSync(join(installed, 'src/Vendor/Rattle/core/specs'), join(core, 'src'), { recursive: true });
  writeProject({ name: 'Core', mounts: STANDARD_MOUNTS }, core);
  const output = run('setup', 'rattle', '--generated', core);
  const settings = JSON.parse(output.slice(output.indexOf('{')));

  writeProject({
    name: 'consumer',
    mounts: { ...mounts, rattle_lemmas: settings.mounts.rattle_lemmas },
    'native-extensions': ['nat', 'char', 'string'],
  });
  execFileSync(ANTT, ['check', '--no-cache', 'src'], { cwd, stdio: 'inherit' });
}

/** Replaces the first card of an area by one that cannot stand there. */
function checkDamagedCards() {
  const file = join(installed, 'data/index/Adapter.jsonl');
  const otherFile = join(installed, 'data/index/Analysis.jsonl');
  const lines = readFileSync(file, 'utf8').split('\n');
  const card = JSON.parse(lines[0]);
  const other = JSON.parse(readFileSync(otherFile, 'utf8').split('\n')[0]);

  for (const [replacement, area, problem] of [
    [{ ...card, id: other.id }, 'Analysis', `Duplicate id ${other.id}`],
    [other, 'Adapter', `Wrong area for ${other.id}`],
    [{ id: card.id }, 'Adapter', `Invalid card ${card.id}`],
  ] as const) {
    writeFileSync(file, [JSON.stringify(replacement), ...lines.slice(1)].join('\n'));
    const expected = `Cannot read data/index/${area}.jsonl line 1: ${problem}. Reinstall rattle-lemmas.`;
    for (const args of [
      ['show', replacement.id],
      ['find', card.name],
    ]) {
      const refused = attempt(...args);
      assert.equal(refused.status, ExitCode.CANNOT_RUN);
      assert.equal(refused.stderr.trim(), expected);
    }
  }
  writeFileSync(file, lines.join('\n'));
}

/** Cuts an area off after its first card, or goes on with a record that is no card. */
function checkDamagedFile() {
  const file = join(installed, 'data/index/List.jsonl');
  const contents = readFileSync(file);
  const firstLine = contents.subarray(0, contents.indexOf('\n') + 1);
  for (const [damaged, problem] of [
    [firstLine, 'Expected .* records, found 1'],
    [Buffer.concat([firstLine, Buffer.from('{}\n')]), 'Missing id'],
    [Buffer.concat([firstLine, Buffer.from('{\n')]), 'Invalid JSON'],
  ] as const) {
    writeFileSync(file, damaged);
    const expected = new RegExp(
      `^Cannot read data/index/List.jsonl line 2: ${problem}. Reinstall rattle-lemmas.$`,
    );
    for (const args of [['find', 'length'], ['mcp']]) {
      const refused = attempt(...args);
      assert.equal(refused.status, ExitCode.CANNOT_RUN);
      assert.match(refused.stderr.trim(), expected);
    }
  }
}

/** Returns the archive, after checking that npm installed exactly these bytes. */
function checkArchive(tarball: string): Buffer {
  const archive = readFileSync(join(cwd, tarball));
  const digest = createHash('sha512').update(archive).digest('base64');
  const lock = JSON.parse(readFileSync(join(cwd, 'package-lock.json'), 'utf8'));
  const { integrity } = lock.packages['node_modules/rattle-lemmas'];
  assert.equal(integrity, `sha512-${digest}`, 'archive differs from npm install');
  return archive;
}
