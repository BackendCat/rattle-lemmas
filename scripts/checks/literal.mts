/**
 * Follows the directions that the installed command prints, word for word, in an empty project:
 * searches, runs the printed steps, saves the printed files and checks them with AnTT.
 * @module
 */

import assert from 'node:assert/strict';
import { exec } from 'node:child_process';
import { once } from 'node:events';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isTacticId, RATTLE_URL } from '../../cli/catalog/card.mts';
import { ExitCode } from '../../cli/commands/options.mts';
import { CHECKOUT, readJson } from '../../cli/paths.mts';
import { shell } from '../../cli/show/shell.mts';
import type { Guide } from '../../cli/show/show.mts';
import { checkDocs, type Run } from './doc-commands.mts';

/** A status marks a reply that is not an answer but a hint, which leads to one. */
const CASES = [
  ['find family.17', /Needs module parameters .*[\s\S]*Witness .*apenugon\/rattle-seeds.*#L326/],
  ['find solver_examples.Casts.nat-sub', /from solver.Field use CharZero/],
  ['find tactic.order', /tactic\.order +tactic/],
  ['find native.List.length-reverse', /from native.List use length-reverse/],
  ['find did_open', /Needs Rattle.std.types from a Rattle crate/],
  ['find pow-rem', /from rattle_lemmas.Nat use pow-rem/],
  ['find family.167', /Checked application[\s\S]*bit_and-two-pow-sub-one 4 x/],
  ['find family.70', /Premises or types differ[\s\S]*tactic\.eight +tactic/],
  ['show rattle_lemmas.Bits.fewer_zeros', /mod-two-pow_of_le/, ExitCode.WRONG_INPUT],
  [
    'find --as uses native.List.drop-drop',
    /npx -y rattle-lemmas find --as name -- native.List.drop-drop/,
    ExitCode.NOTHING_FOUND,
  ],
] as const;

const MISS = "find '(a b : Nat) -> b < a -> a < b'";

const WORKSPACE_IDS = [
  'rattle_lemmas.Slice.drop_take_swap',
  'Rattle.core.specs.Lemmas.Traits.Skipping.no_items',
];

/** What every project of this check starts from. */
interface Consumer {
  installedProject: string;
  version: string;
  home: string;
  env: Record<string, string>;
}

/**
 * Provide only the prerequisites and local mirrors of the two transports.
 * npm can install the unpublished version, and git fetches the actual pin.
 */
export async function literalConsumers(
  installedProject: string,
  archive: string,
  kinds: Map<string, string>,
) {
  const manifest = readJson<Manifest>(
    join(installedProject, 'node_modules/rattle-lemmas/package.json'),
  );
  const home = mkdtempSync(join(tmpdir(), 'literal-'));
  const server = createRegistry(manifest, archive, readFileSync(join(installedProject, archive)));
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    writeMirrors(home, address.port);

    const consumer = { installedProject, version: manifest.version, home, env: consumerEnv(home) };
    const docs = await inProject(consumer, (cwd, run) => checkDocs(cwd, consumer.env, run));
    const directions = await followAll(consumer, kinds);
    return { docs, directions };
  } finally {
    server.close();
    rmSync(home, { recursive: true, force: true });
  }
}

interface Manifest {
  name: string;
  version: string;
}

function createRegistry(manifest: Manifest, archive: string, bytes: Buffer): Server {
  const { name, version } = manifest;
  return createServer((request, response) => {
    if (request.url === `/${archive}`) return response.end(bytes);
    if (request.url !== `/${name}`) return response.writeHead(404).end();

    const dist = { tarball: `http://${request.headers.host}/${archive}` };
    const versions = { [version]: { ...manifest, dist } };
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ name, versions, 'dist-tags': { latest: version } }));
  });
}

function writeMirrors(home: string, port: number) {
  const registry = `http://127.0.0.1:${port}/`;
  const checkout = pathToFileURL(realpathSync(CHECKOUT)).href;
  writeFileSync(join(home, '.npmrc'), `registry=${registry}\naudit=false\nfund=false\n`);
  writeFileSync(join(home, '.gitconfig'), `[url "${checkout}"]\n  insteadOf = ${RATTLE_URL}\n`);
}

function consumerEnv(home: string): Record<string, string> {
  const paths = (process.env.PATH ?? '').split(delimiter);
  const ownPaths = paths.filter((path) => !path.endsWith('node_modules/.bin'));
  const antt = join(CHECKOUT, 'antt/target/release');
  return { HOME: home, TMPDIR: tmpdir(), PATH: [antt, ...ownPaths].join(delimiter) };
}

type ProjectCheck<T> = (cwd: string, run: Run) => Promise<T>;

async function inProject<T>(consumer: Consumer, check: ProjectCheck<T>): Promise<T> {
  const cwd = mkdtempSync(join(consumer.home, 'project-'));
  try {
    cpSync(consumer.installedProject, cwd, { recursive: true, verbatimSymlinks: true });
    const run = createRun(cwd, consumer.env);
    await run('! command -v rattle-lemmas');
    return await check(cwd, run);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

/** Runs the check in a package of an npm workspace, where npm installs above the package. */
async function inWorkspace<T>(consumer: Consumer, check: ProjectCheck<T>): Promise<T> {
  const manifest = readJson<object>(join(consumer.installedProject, 'package.json'));
  const workspace = { ...manifest, private: true, workspaces: ['app'] };
  return inProject(consumer, async (root) => {
    const app = join(root, 'app');
    mkdirSync(app);
    writeFileSync(join(root, 'package.json'), JSON.stringify(workspace));
    writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'app', private: true }));

    const run = createRun(app, consumer.env);
    await run(`npm install rattle-lemmas@${consumer.version}`);
    return check(app, run);
  });
}

function createRun(cwd: string, env: Record<string, string>): Run {
  return (command, status = ExitCode.FOUND) =>
    new Promise((resolve, reject) => {
      exec(command, { cwd, env }, (error, stdout, stderr) => {
        if ((error ? error.code : 0) !== status) {
          reject(new Error(`${command}\n${stdout}${stderr}`));
        } else {
          resolve(status === ExitCode.WRONG_INPUT ? stderr : stdout);
        }
      });
    });
}

/** Follows the cases, then one lemma of each kind that the cases did not reach. */
async function followAll(consumer: Consumer, kinds: Map<string, string>) {
  const pending = new Map([...kinds].map(([id, kind]) => [kind, id]));
  const recoveries = CASES.filter(([, , status]) => status);
  const misses = 1;
  const total = pending.size + recoveries.length + misses + WORKSPACE_IDS.length;

  let passed = 0;
  for (const [query, expected, status] of CASES) {
    const id = await inProject(consumer, (cwd, run) => follow(cwd, run, query, expected, status));
    // A recovery counts for itself, so the kind that it leads to stays pending.
    if (status || pending.delete(kinds.get(id) ?? '')) {
      passed++;
    }
    console.log('Followed printed directions:', query);
  }
  await inProject(consumer, (_, run) => followMiss(run));
  console.log('Followed printed directions:', MISS);
  passed++;

  for (const [kind, id] of pending) {
    const query = shell('find', '--', id);
    const shown = await inProject(consumer, (cwd, run) => follow(cwd, run, query, /./));
    assert.equal(shown, id, kind);
    console.log('Followed printed directions:', query, `(${kind})`);
    passed++;
  }
  for (const id of WORKSPACE_IDS) {
    await inWorkspace(consumer, (cwd, run) => followHoisted(cwd, run, id));
    console.log('Followed workspace directions:', id);
    passed++;
  }

  assert.equal(passed, total);
  console.log(passed, 'direction kinds including miss and recovery paths');
  return { total, passed };
}

async function followMiss(run: Run) {
  const reply = await run(`npx -y rattle-lemmas ${MISS}`, ExitCode.NOTHING_FOUND);
  assert.match(reply, /Nothing in the index/);
  assert.doesNotMatch(reply, /rattle-lemmas find|npx |antt check/);
}

/** The printed mounts have to point to the package above the workspace package. */
async function followHoisted(cwd: string, run: Run, id: string) {
  const hoisted = /"\.\.\/node_modules\/rattle-lemmas[/"]/;
  const checkedRun: Run = async (command, status) => {
    const output = await run(command, status);
    if (command.endsWith(' setup rattle')) {
      assert.match(output, hoisted);
    }
    return output;
  };
  assert.equal(await follow(cwd, checkedRun, shell('find', '--', id), hoisted), id);
}

/**
 * Only the two plain-text replies supply directions. No JSON CLI, index,
 * setup defaults, or additional AnTT input is available to this reader.
 */
async function follow(
  cwd: string,
  run: Run,
  query: string,
  expected: RegExp,
  status: ExitCode = ExitCode.FOUND,
): Promise<string> {
  const reply = await run(`npx -y rattle-lemmas ${query}`, status);
  const isHint = status !== ExitCode.FOUND;
  const found = isHint ? await run(capture(reply, /npx -y rattle-lemmas find .*$/m)) : reply;
  const [, firstAnswer] = found.split('\n\n');
  const evidence = firstAnswer.match(/^ {2}Evidence from (\S+?)(?:\. |$)/m)?.[1];
  const id = evidence ?? firstAnswer.split(' ')[0];

  const shown = await run(capture(found, /^(?:Project settings|Related proof|Sources): (.+)$/m, 1));
  assert.match(reply + found + shown, expected);
  if (/^Sources:/m.test(found)) {
    assert.match(shown, /^https:\/\/github\.com\/.+#L\d+$/m);
    assert.doesNotMatch(found + shown, /antt check|^Save as /m);
    return id;
  }

  if (found.includes('Needs module parameters')) {
    assert.doesNotMatch(found, /^mod /m);
  }
  assert.equal(capture(found, /antt check.*$/m), 'antt check src');
  await followGuide(cwd, run, shown);
  return id;
}

/** Runs the printed steps, then saves and checks each printed file with the printed settings. */
async function followGuide(cwd: string, run: Run, shown: string) {
  const steps = capture(
    shown,
    /\n\n((?:npm install .*?\n)?mkdir rattle && git init .+?(?:\nnpx .+)?)\nMerge into /,
    1,
  );
  for (const command of steps.split('\n')) {
    await run(command);
  }

  const merge = shown.match(/^Merge into (\S+)\n(\{[\s\S]*?^\})/m);
  assert.ok(merge, shown);
  const [, settingsPath, settings] = merge;
  const files = [
    ...shown.matchAll(
      /^(?:Save|Or save) as (\S+) in project (\S+)\n([\s\S]*?)\n\n(?=Needs |Or save |npm |mkdir )/gm,
    ),
  ];
  assert.ok(files.length, shown);

  for (const [, path, name, text] of files) {
    const file = join(cwd, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${text}\n`);
    writeFileSync(join(cwd, settingsPath), JSON.stringify({ name, ...JSON.parse(settings) }));
    await run('antt check src');
  }
}

function capture(text: string, pattern: RegExp, group = 0): string {
  const match = text.match(pattern);
  assert.ok(match, text);
  return match[group];
}

/**
 * Group by the decisions a reader must make. Keep the printed reader
 * independent of this inventory: it gets a query, never a guide or id map.
 */
export function directionKind(guide: Guide): string {
  const { kind, statement, instead, related, evidence, examples, importFile, requires } = guide;
  return [
    kind,
    statement === null && 'withheld',
    instead && (isTacticId(instead.id) ? 'tactic replacement' : 'import replacement'),
    related && 'related',
    importFile && 'module',
    requires && 'prerequisite',
    evidence?.application && 'application',
    evidence && !evidence.application && (evidence.warning ? 'warning' : 'witness'),
    examples.length === 1 && 'example',
    examples.length > 1 && 'alternatives',
    ...guide.steps.map((step) => step.split(' ')[0]),
  ]
    .filter(Boolean)
    .join(' ');
}
