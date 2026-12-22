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
import type { Source } from '../../cli/catalog/card.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { CHECKOUT, ROOT, readJson, UPSTREAM } from '../../cli/paths.mts';
import { auditInstalled } from '../checks/audit-consumers.mts';
import { literalConsumers } from '../checks/literal.mts';
import { checkParity } from '../checks/parity.mts';
import { record } from '../checks/results.mts';
import { readRetirements } from '../harvest/review.mts';
import { reviewedId } from '../library/answers.mts';
import { checkReleasePins } from './release-pins.mts';

const cwd = mkdtempSync(join(tmpdir(), 'rattle-lemmas-pack-'));
const bin = join(cwd, 'node_modules/.bin/rattle-lemmas');
const installed = join(cwd, 'node_modules/rattle-lemmas');
const antt = join(CHECKOUT, 'antt/target/release/antt');
const std = join(CHECKOUT, 'antt/lib');
const toolchain = { std, native: join(std, 'native') };
const client = new Client({ name: 'pack-test', version: '1' });

function find(...args: string[]) {
  const output = execFileSync(bin, ['find', '--json', ...args], { cwd, encoding: 'utf8' });
  return JSON.parse(output).results[0].id;
}

async function show(id: string) {
  const response = await client.callTool({ name: 'show_lemma', arguments: { id } });
  const guide = CallToolResultSchema.parse(response).structuredContent;
  assert.ok(guide);
  return guide;
}

function checkConsumer(guide: Record<string, unknown>, source: string) {
  assert.ok(guide.project && typeof guide.project === 'object');
  assert.ok(Array.isArray(guide.steps));
  const project = { name: 'consumer', ...guide.project };
  writeFileSync(join(cwd, 'antt-project.json'), JSON.stringify(project));
  writeFileSync(join(cwd, 'src/Lib.antt'), `${source}\n`);
  execFileSync(antt, ['check', 'src'], {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ANTT_CACHE_DIR: mkdtempSync(join(cwd, 'consumer-cache-')) },
  });
}

try {
  console.log('Testing tarball in', cwd);
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  writeFileSync(join(ROOT, 'dist/stale.mjs'), '');
  execFileSync('npm', ['pack', '--pack-destination', cwd, '--loglevel=error'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  const archives = readdirSync(cwd).filter((name) => name.endsWith('.tgz'));
  const [tarball] = archives;
  writeFileSync(join(cwd, 'package.json'), '{}\n');
  execFileSync(
    'npm',
    [
      'install',
      '--package-lock=true',
      '--omit=dev',
      '--no-audit',
      '--no-fund',
      '--prefer-offline',
      join(cwd, tarball),
    ],
    { cwd, stdio: 'inherit' },
  );

  checkReleasePins(installed);
  assert.ok(!existsSync(join(installed, 'docs/banner.png')));
  assert.ok(!existsSync(join(installed, 'dist/stale.mjs')), 'stale build output in package');
  for (const path of [
    'src',
    'skill',
    'docs/Apache-2.0.txt',
    'docs/USING.md',
    'docs/MIT-notices.txt',
    'LICENSE',
    'NOTICE',
    'README.md',
  ]) {
    const files =
      path === 'src' || path === 'skill'
        ? readdirSync(join(ROOT, path), { recursive: true, withFileTypes: true })
            .filter((entry) => entry.isFile())
            .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)))
        : [path];
    for (const file of files) {
      assert.deepEqual(readFileSync(join(installed, file)), readFileSync(join(ROOT, file)));
    }
  }
  // Mirror the public index. Only the root std and native mounts are rewritten.
  const standalone = join(cwd, 'standalone');
  cpSync(join(installed, 'src'), join(standalone, 'src'), { recursive: true });
  const config = readJson<{ mounts: Record<string, string> }>(join(installed, 'antt-project.json'));
  Object.assign(config.mounts, toolchain);
  writeFileSync(join(standalone, 'antt-project.json'), JSON.stringify(config));
  execFileSync(antt, ['check', 'src'], {
    cwd: standalone,
    stdio: 'inherit',
    env: { ...process.env, ANTT_CACHE_DIR: join(cwd, 'antt-cache') },
  });

  const run = (...args: string[]) => execFileSync(bin, args, { cwd, encoding: 'utf8' });
  const help = run('help');
  assert.equal(run('-h'), help);
  assert.equal(run('--help'), help);
  assert.equal(run('--version').trim(), help.split('\n')[0]);
  const goal = '(t : Bool) \u2192 (t \u2261 true) \u228e (t \u2261 false)';
  assert.equal(JSON.parse(run('find', '--json', goal)).results[0].match, 'similar');
  assert.equal(spawnSync(bin, ['find', '--as', 'name', '--', '--help'], { cwd }).status, 1);
  for (const args of [
    ['unknown'],
    ['setup'],
    ['setup', 'missing'],
    ['find', '--limit'],
    ['show', 'invalid.id'],
  ]) {
    const run = spawnSync(bin, args, { cwd, encoding: 'utf8' });
    assert.equal(run.status, 2, run.stderr);
    assert.doesNotMatch(run.stderr, /\bat |ERR_|node:|file:\/\//);
  }
  const internal = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', 'import "rattle-lemmas/dist/catalog/read-index.mjs"'],
    { cwd, encoding: 'utf8' },
  );
  assert.match(internal.stderr, /ERR_PACKAGE_PATH_NOT_EXPORTED/);
  const empty = join(cwd, 'empty');
  mkdirSync(empty);
  const swap = reviewedId('slice.drop_take_swap');
  const drop = reviewedId('elem.at_dropped');
  const route = (id: string) =>
    `from ${id.slice(0, id.lastIndexOf('.'))} use ${id.split('.').at(-1)}`;
  const bare = execFileSync(bin, ['find', swap], { cwd: empty, encoding: 'utf8' });
  assert.ok(bare.includes(route(swap)));
  assert.equal(find('length', 'take'), 'native.List.take-length');
  assert.equal(find('--as', 'uses', 'length,take'), 'native.List.take-length');
  const tactic = readAllCards().find((c) => c.id === 'tactic.and-right')!;
  if (readRetirements().some((row) => row.fingerprint === tactic.fingerprint)) {
    const hits = spawnSync(bin, ['find', '--json', tactic.id], { cwd, encoding: 'utf8' });
    assert.deepEqual(JSON.parse(hits.stdout).results, []);
  } else {
    assert.equal(find('--as', 'goal', '(a b : Bool) -> a && b = true -> b = true'), tactic.id);
  }
  assert.equal(find('--as', 'name', 'length-take'), 'native.List.length-take');

  await client.connect(new StdioClientTransport({ command: bin, args: ['mcp'], cwd }));
  const { kinds, total, passed, guides } = await checkParity(installed, client);
  record('parity', { total, passed });
  const { directions, docs } = await literalConsumers(cwd, tarball, kinds);
  record('directions', directions);
  record('docs', { ...docs, note: `sample of ${docs.total}` });
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), ['find_lemma', 'show_lemma']);
  const [fin] = (await show('std.Quot.FinMap.update_same')).sources as Source[];
  assert.equal(fin.path, 'antt/third_party/cubical/lib/src/Quot/FinMap.antt');
  assert.equal(fin.line, 54);
  assert.equal(fin.licence, 'MIT');
  const [list] = (await show('std.List.append_inj')).sources as Source[];
  assert.equal(list.path, 'antt/third_party/lean4/lib/src/List.antt');
  const guide = await show(swap);
  assert.deepEqual(JSON.parse(run('show', '--json', swap)), guide);
  assert.deepEqual(guide.imports, [route(swap)]);
  const steps = guide.steps as string[];
  assert.equal(
    steps[0],
    'npm install rattle-lemmas@' +
      readJson<{ version: string }>(join(installed, 'package.json')).version,
  );
  assert.ok(steps[1].includes(UPSTREAM));
  symlinkSync(CHECKOUT, join(cwd, 'rattle'), 'dir');
  assert.equal(steps[2], 'npx -y rattle-lemmas setup rattle');
  execFileSync('sh', ['-c', steps[2]], { cwd });
  auditInstalled(cwd, guides);
  const { mounts } = guide.project as { mounts: Record<string, string> };
  assert.equal(mounts.rattle_lemmas, 'node_modules/rattle-lemmas');
  for (const mount of Object.values(mounts)) assert.ok(existsSync(join(cwd, mount)), mount);
  mkdirSync(join(cwd, 'src'));
  checkConsumer(guide, guide.imports.join('\n'));

  for (const [id, example] of [
    [drop, 'drop_get'],
    ['native.List.replicate-append-replicate', 'replicate_snoc'],
    ['tactic.and-right', 'and-right'],
    ['tactic.not_true', 'not_true'],
    ['tactic.then_equal', 'then_equal'],
  ]) {
    const item = await show(id);
    assert.ok(Array.isArray(item.examples));
    const goal = item.examples.find((text) => text.includes(`\n${example} `));
    assert.ok(goal, example);
    checkConsumer(item, goal);
  }
  const elem = await show(drop);
  assert.deepEqual(elem.imports, [route(drop)]);
  const project = { name: 'consumer', mounts, 'native-extensions': ['nat'] };
  checkConsumer(elem, `${elem.imports.join('\n')}\n${route(reviewedId('bits.bit-test'))}`);

  const core = join(cwd, 'core');
  cpSync(join(installed, 'src/Vendor/Rattle/core/specs'), join(core, 'src'), { recursive: true });
  writeFileSync(
    join(core, 'antt-project.json'),
    JSON.stringify({ name: 'Core', mounts: toolchain }),
  );
  execFileSync(bin, ['setup', 'rattle', '--generated', core], { cwd });
  project.mounts.rattle_lemmas += '/.cache/generated';
  project['native-extensions'].push('char', 'string');
  writeFileSync(join(cwd, 'antt-project.json'), JSON.stringify(project));
  execFileSync(antt, ['check', '--no-cache', 'src'], { cwd, stdio: 'inherit' });
  const adapter = join(installed, 'data/index/Adapter.jsonl');
  const lines = readFileSync(adapter, 'utf8').split('\n');
  const original = JSON.parse(lines[0]);
  const other = JSON.parse(
    readFileSync(join(installed, 'data/index/Analysis.jsonl'), 'utf8').split('\n')[0],
  );
  for (const [replacement, area, problem] of [
    [{ ...original, id: other.id }, 'Analysis', `Duplicate id ${other.id}`],
    [other, 'Adapter', `Wrong area for ${other.id}`],
    [{ id: original.id }, 'Adapter', `Invalid card ${original.id}`],
  ] as const) {
    writeFileSync(adapter, [JSON.stringify(replacement), ...lines.slice(1)].join('\n'));
    for (const args of [
      ['show', replacement.id],
      ['find', original.name],
    ]) {
      const result = spawnSync(bin, args, { cwd, encoding: 'utf8' });
      assert.equal(result.status, 3);
      assert.equal(
        result.stderr.trim(),
        'Cannot read data/index/' +
          area +
          '.jsonl line 1: ' +
          problem +
          '. Reinstall rattle-lemmas.',
      );
    }
  }
  writeFileSync(adapter, lines.join('\n'));
  const listFile = join(installed, 'data/index/List.jsonl');
  const bytes = readFileSync(listFile);
  const first = bytes.subarray(0, bytes.indexOf(10) + 1);
  for (const [contents, problem] of [
    [first, 'Expected .* records, found 1'],
    [Buffer.concat([first, Buffer.from('{}\n')]), 'Missing id'],
    [Buffer.concat([first, Buffer.from('{\n')]), 'Invalid JSON'],
  ] as const) {
    writeFileSync(listFile, contents);
    for (const args of [['find', 'length'], ['mcp']]) {
      const run = spawnSync(bin, args, { cwd, encoding: 'utf8' });
      assert.equal(run.status, 3);
      assert.match(
        run.stderr.trim(),
        new RegExp(
          `^Cannot read data/index/List.jsonl line 2: ${problem}. Reinstall rattle-lemmas.$`,
        ),
      );
    }
  }
  const archive = readFileSync(join(cwd, tarball));
  const lock = JSON.parse(readFileSync(join(cwd, 'package-lock.json'), 'utf8'));
  assert.equal(
    lock.packages['node_modules/rattle-lemmas'].integrity,
    `sha512-${createHash('sha512').update(archive).digest('base64')}`,
    'archive differs from npm install',
  );
  record('archive', {
    total: archives.length,
    passed: archives.filter((name) => name === tarball).length,
  });
  if (process.env.PACK_TEST_OUTPUT) writeFileSync(process.env.PACK_TEST_OUTPUT, archive);
  console.log('Installed CLI and MCP tools passed');
} finally {
  await client.close();
  rmSync(cwd, { recursive: true, force: true });
}
