import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { records, writeRecords } from '../../cli/catalog/jsonl.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import { ROOT, readJson } from '../../cli/paths.mts';
import { promoted } from '../index/index-ecosystem.mts';
import { answerCard, reviewedId, scratchModule } from '../library/answers.mts';
import { FamilyStatus, group, type Queued } from './candidates.mts';
import { propose, queueWitnesses, reviewedAnswers, type Witness, witnessKey } from './review.mts';
import { initial, REVIEWED_BASELINE, record } from './state.mts';

const tactic = reviewedAnswers().find((row) => row.answer?.name === 'either')!;
const letters = reviewedAnswers().find((row) => row.answer?.name === 'some-letters')!;
const dropped = reviewedId('elem.at_dropped');
const promotion = readAllCards().find((card) => card.id === dropped)!;
const declaration: Queued = {
  fingerprint: promotion.fingerprint,
  statement: promotion.statement,
  source: promotion.sources[0],
  witnesses: [],
  proofs: ['a'.repeat(64)],
  owners: 1,
  status: 'new',
};

function retirement(row: Queued) {
  const heads = Object.fromEntries(
    [row.source, ...row.witnesses].map((s) => [s.repo.toLowerCase(), null]),
  );
  return {
    fingerprint: row.fingerprint,
    date: '2026-12-19T00:00:00Z',
    reason: 'no witnesses found in a complete scan',
    scan: { through: initial().since, repositoriesSeen: Object.keys(heads).length, heads },
  };
}

function fixture(t: TestContext, answer = tactic) {
  const cwd = mkdtempSync(join(tmpdir(), 'harvest-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const path of [
    'package.json',
    'antt-project.json',
    'cli',
    'scripts',
    'docs',
    'LICENSE',
    'UPSTREAM',
  ]) {
    cpSync(join(ROOT, path), join(cwd, path), { recursive: true });
  }
  mkdirSync(join(cwd, '.cache'));
  mkdirSync(join(cwd, 'data'));
  for (const path of ['data/index', 'node_modules']) {
    symlinkSync(join(ROOT, path), join(cwd, path), 'dir');
  }
  for (const file of ['families.jsonl', 'harvest-baseline.json']) {
    cpSync(join(ROOT, 'data', file), join(cwd, 'data', file));
  }
  writeRecords(join(cwd, 'data/queue-proofs.jsonl'), [
    { fingerprint: answer.fingerprint, proofs: queueWitnesses(answer).map((w) => w.proof) },
  ]);
  writeRecords(join(cwd, 'data/answers.jsonl'), [answer]);
  writeRecords(join(cwd, 'data/queue.jsonl'), [answer, declaration]);
  const data = {
    promoted: [promotion],
    'harvest-witnesses': [],
    'review-retirements': [],
    'harvest-summary': {
      scan: { repositoriesSeen: 0, pending: 0, missed: 0 },
      families: 2,
      outcomes: {},
    },
  };
  for (const [file, value] of Object.entries(data)) {
    writeFileSync(join(cwd, 'data', `${file}.json`), `${JSON.stringify(value, null, 2)}\n`);
  }
  writeFileSync(join(cwd, 'UPSTREAM'), execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT }));
  return cwd;
}

// The index and cards are directories below the harvest records.
function copyRecords(from: string, to: string) {
  const data = join(from, 'data');
  for (const entry of readdirSync(data, { withFileTypes: true })) {
    if (entry.isFile()) cpSync(join(data, entry.name), join(to, 'data', entry.name));
  }
}

function runTool(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, ['--import', 'tsx', ...args], {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      RATTLE_UPSTREAM: ROOT,
      GITHUB_TOKEN: 'fixture',
      PATH: `${cwd}:/usr/bin`,
    },
  });
}

for (const name of ['either', 'at_shift', 'get-or-of']) {
  test(`a frozen new family can receive a checked answer for ${name}`, (t) => {
    const answer = reviewedAnswers().find((row) => row.answer?.name === name)!;
    const cwd = fixture(t, answer);
    const queue = join(cwd, 'data/queue.jsonl');
    const discovery = records<Queued>(join(ROOT, 'data/queue.jsonl')).find(
      (row) => row.fingerprint === answer.fingerprint,
    )!;
    writeRecords(queue, [{ ...discovery, status: 'new' }, declaration]);
    const frozen = readFileSync(queue, 'utf8');
    const result = runTool(cwd, 'scripts/harvest/numbers.mts', '--refresh');
    assert.equal(result.status, 0, result.stderr);
    const { outcomes, upstream, registry } = JSON.parse(result.stdout);
    assert.equal(outcomes.new, 0);
    assert.equal(outcomes[answer.status], answer.status === FamilyStatus.REGISTRY ? 2 : 1);
    assert.equal(upstream.applications, Number(answer.status === FamilyStatus.UPSTREAM));
    assert.equal(registry.applications, Number(answer.status === FamilyStatus.REGISTRY));
    assert.equal(registry.promotions, 1);
    const search = runTool(cwd, 'cli/cli.mts', 'find', '--json', name);
    assert.equal(search.status, 0, search.stderr);
    const [hit] = JSON.parse(search.stdout).results;
    assert.equal(
      hit.kind,
      answer.status === FamilyStatus.REGISTRY
        ? 'rattle-lemmas'
        : answer.status === FamilyStatus.UPSTREAM
          ? 'rattle'
          : 'tactic',
    );
    assert.equal(hit.checked, true);
    assert.ok(
      hit.examples[0].endsWith(
        name === 'get-or-of' ? 'grind (get_or-of-get_elem?)' : answer.answer!.proof,
      ),
    );
    assert.equal(readFileSync(queue, 'utf8'), frozen);
  });
}

test('weekly harvest logs the summary outcomes for a promotion of a frozen new family', (t) => {
  const cwd = fixture(t);
  copyRecords(ROOT, cwd);
  const queue = join(cwd, 'data/queue.jsonl');
  const rows = records<Queued>(queue);
  const [first] = promoted();
  rows.find((row) => row.fingerprint === first.fingerprint)!.status = 'new';
  writeRecords(queue, rows);
  writeFileSync(
    join(cwd, 'mock.mjs'),
    `
    globalThis.fetch = async url => url.includes("search/") ?
      Response.json({ items: [], total_count: 0, incomplete_results: false }) :
      Response.json({ full_name: url.split("repos/")[1], private: false, pushed_at: "2026-12-16T00:00:00Z" });
  `,
  );
  const weekly = runTool(cwd, '--import', './mock.mjs', 'scripts/harvest/collect.mts', '--weekly');
  assert.equal(weekly.status, 0, weekly.stderr);
  const summary = runTool(cwd, 'scripts/harvest/numbers.mts', '--refresh');
  assert.equal(summary.status, 0, summary.stderr);
  for (const [status, count] of Object.entries(JSON.parse(summary.stdout).outcomes)) {
    assert.match(weekly.stdout, new RegExp(`^${status} ${count}$`, 'm'));
  }
});

test('a truncated reviewed baseline key stops local and weekly harvest before discovery', (t) => {
  const cwd = fixture(t);
  const path = join(cwd, 'data/harvest-baseline.json');
  const keys = readJson<string[]>(path);
  keys[14] = keys[14].slice(0, -1);
  writeFileSync(path, JSON.stringify(keys));
  writeFileSync(
    join(cwd, 'mock.mjs'),
    `
    globalThis.fetch = async url => {
      console.log("fetch", url);
      return Response.json({ items: [], total_count: 0, incomplete_results: false });
    };
  `,
  );
  for (const args of [[], ['--weekly']]) {
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', '--import', './mock.mjs', 'scripts/harvest/collect.mts', ...args],
      {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, RATTLE_UPSTREAM: ROOT, GITHUB_TOKEN: 'fixture' },
      },
    );
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /ZodError/);
    assert.doesNotMatch(result.stdout, /fetch/);
    assert.deepEqual(readdirSync(join(cwd, '.cache')), []);
  }
});

test('failed HEAD bodies and fixed-list lookups are isolated, search errors are fatal', (t) => {
  const cwd = fixture(t);
  const state = initial();
  state.pending = [{ repo: 'a/gone', pushed: '2026-12-19T00:00:00Z' }];
  state.seen['a/gone'] = {
    commit: 'a'.repeat(40),
    pushed: '2026-12-18T00:00:00Z',
    files: 0,
    skipped: [],
    candidates: [],
  };
  const cache = join(cwd, '.cache/harvest.json');
  writeFileSync(cache, JSON.stringify(state));
  writeFileSync(
    join(cwd, 'mock.mjs'),
    `
    globalThis.fetch = async url => {
      if (url.includes("search/") && !process.env.DENY)
        return Response.json({ items: [], total_count: 0, incomplete_results: false });
      if (url.includes("ari92p/")) return new Response(null, { status: 403 });
      if (url.includes("/commits/HEAD") || url.includes("bruce3401/"))
        return new Response(new ReadableStream({start(c) { c.error(new TypeError("terminated")); }}));
      if (url.includes("repos/")) return Response.json({
        full_name: url.split("repos/")[1], private: false, pushed_at: "2026-12-16T00:00:00Z" });
      return new Response(null, { status: 404 });
    };
  `,
  );
  const run = (deny?: string, ...args: string[]) =>
    spawnSync(
      process.execPath,
      ['--import', 'tsx', '--import', './mock.mjs', 'scripts/harvest/collect.mts', ...args],
      {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, RATTLE_UPSTREAM: ROOT, GITHUB_TOKEN: 'fixture', DENY: deny },
      },
    );
  const files = ['queue.jsonl', 'harvest-witnesses.json', 'harvest-summary.json'];
  const snapshot = () => files.map((file) => readFileSync(join(cwd, 'data', file)));
  const before = snapshot();
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Skipped repository read: a\/gone/);
  const counts = () =>
    readJson<{ missed: number; pending: number; baselineFingerprints: number }>(
      join(cwd, '.cache/harvest-result.json'),
    );
  assert.equal(counts().pending, 1);
  assert.equal(counts().missed, 2);
  const fatal = run('yes');
  assert.notEqual(fatal.status, 0);
  assert.match(fatal.stderr, /GitHub HTTP 404/);
  for (const stale of ['{', JSON.stringify({ ...state, baseline: ['1'.repeat(64)] })]) {
    writeFileSync(cache, stale);
    const weekly = run(undefined, '--weekly');
    assert.equal(weekly.status, 0, weekly.stderr);
    assert.equal(readFileSync(cache, 'utf8'), stale);
    assert.equal(counts().pending, 0);
    assert.equal(counts().missed, 2);
    assert.equal(counts().baselineFingerprints, REVIEWED_BASELINE.length);
    assert.deepEqual(readJson(join(cwd, '.cache/harvest-review.json')), []);
    assert.deepEqual(snapshot(), before);
  }
});

function renderer(cwd: string) {
  const git = join(cwd, 'git');
  mkdirSync(join(cwd, 'base'));
  copyRecords(cwd, join(cwd, 'base'));
  writeFileSync(
    git,
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this is a shell expansion.
    '#!/bin/sh\nif [ "$1" = show ]; then cat "base/${2#HEAD:}"; else exec /usr/bin/git "$@"; fi\n',
    { mode: 0o755 },
  );
  return () =>
    spawnSync(process.execPath, ['--import', 'tsx', 'scripts/harvest/harvest-pr.mts'], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${cwd}:/usr/bin`, REVIEW_URL: 'https://example.org/evidence' },
    });
}

test('revival requires every returning location to belong to the proposed family', (t) => {
  const cwd = fixture(t, letters);
  const other = {
    fingerprint: 'b65e98a0f7eebcba59be1b6ae18b6037850061a12376987c15cac781d98a1498',
    source: {
      repo: 'punnerud/rattle-macos',
      path: 'rattle/tools/arm64-port/M7-symbols/Symbols.antt',
      commit: 'bbf5471177013b4b6d11187172279194828a420e',
      line: 112,
      licence: 'Apache-2.0',
    },
    witnesses: [],
    proofs: ['a'.repeat(64)],
    owners: 1,
    statement: null,
    status: 'link-only',
  };
  writeRecords(join(cwd, 'data/queue.jsonl'), [letters, other]);
  const body = renderer(cwd);
  writeFileSync(
    join(cwd, 'base/data/review-retirements.json'),
    JSON.stringify([retirement(letters)]),
  );
  const { fingerprint, source } = letters;
  const proof = queueWitnesses(letters)[0].proof;
  const render = (...sources: Witness['source'][]) => {
    writeFileSync(
      join(cwd, '.cache/harvest-review.json'),
      JSON.stringify(
        sources.map((source) => ({
          fingerprint,
          source,
          proofSha256: proof,
          normalizedLength: 69,
        })),
      ),
    );
    return body();
  };
  const extra = { ...source, repo: 'new/repo' };
  assert.equal(render(source).status, 0);
  assert.equal(render(letters.witnesses[0]).status, 0);
  assert.equal(render({ ...source, commit: '9'.repeat(40), line: 1 }).status, 0);
  for (const invalid of [other.source, extra, { ...source, line: source.line + 1 }]) {
    assert.notEqual(render(invalid).status, 0);
    assert.notEqual(render(source, invalid).status, 0);
  }
  writeFileSync(
    join(cwd, 'data/harvest-witnesses.json'),
    JSON.stringify([{ fingerprint, source: extra, proof }]),
  );
  assert.equal(render(extra).status, 0);
});

test('review requires real additions and refuses a changed committed field', (t) => {
  const cwd = fixture(t);
  const body = renderer(cwd);
  assert.match(body().stderr, /Expected only additions/);
  const queue = join(cwd, 'data/queue.jsonl');
  const rows = records<Queued>(queue);
  const previous = join(cwd, 'base/data/review-retirements.json');
  const key = rows[0].fingerprint;
  writeFileSync(previous, JSON.stringify([retirement(rows[0])]));
  assert.match(body().stderr, /Missing revival evidence/);
  const artifact = join(cwd, '.cache/harvest-review.json');
  const witness = {
    fingerprint: key,
    source: rows[0].source,
    proofSha256: queueWitnesses(tactic)[0].proof,
    normalizedLength: 1,
  };
  for (const invalid of [
    { fingerprint: key },
    { ...witness, proofSha256: 'bad' },
    { ...witness, proofSha256: 'b'.repeat(64) },
    { ...witness, normalizedLength: 0 },
    { ...witness, source: { ...witness.source, path: '../Test.antt' } },
  ]) {
    writeFileSync(artifact, JSON.stringify([invalid]));
    assert.notEqual(body().status, 0);
  }
  writeFileSync(artifact, JSON.stringify([witness]));
  const revival = body();
  assert.equal(revival.status, 0, revival.stderr);
  assert.match(revival.stdout, new RegExp(`Review revived family .*${key}`));
  writeFileSync(previous, '[]\n');
  const retirements = join(cwd, 'data/review-retirements.json');
  writeFileSync(retirements, JSON.stringify([retirement(rows[0])]));
  assert.match(body().stderr, /Changed retirements/);
  writeFileSync(retirements, '[]\n');
  const saved = join(cwd, 'data/harvest-witnesses.json');
  writeFileSync(
    saved,
    `${JSON.stringify(
      [
        ...readJson<unknown[]>(saved),
        {
          fingerprint: rows[0].fingerprint,
          proof: witness.proofSha256,
          source: { ...rows[0].source, repo: 'new/repo' },
        },
      ],
      null,
      2,
    )}\n`,
  );
  const result = body();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Net families added relative to main \| 0/);
  assert.match(result.stdout, /Additional locations for existing families \| 1/);
  assert.match(result.stdout, /normalized lengths\]\(https:\/\/example.org\/evidence\)/);
  writeFileSync(queue, readFileSync(queue, 'utf8').replace('{', '{ '));
  assert.match(body().stderr, /Changed committed rows/);
  rows[0].owners++;
  writeRecords(queue, rows);
  assert.match(body().stderr, /Changed committed rows/);
});

test('retirement keeps evidence, rejects promoted or live families without writes and revives on one witness', (t) => {
  const cwd = fixture(t);
  const row = tactic;
  const key = row.fingerprint;
  const state = initial();
  state.discovered = true;
  for (const { repo } of [row.source, ...row.witnesses, declaration.source]) {
    record(
      state,
      { repo, pushed: state.since },
      { commit: null, files: 0, skipped: [], candidates: [] },
    );
  }
  const cache = join(cwd, '.cache/harvest.json');
  const retired = join(cwd, 'data/review-retirements.json');
  const snapshot = () =>
    [
      'queue.jsonl',
      'answers.jsonl',
      'harvest-witnesses.json',
      'harvest-summary.json',
      'promoted.json',
    ].map((file) => readFileSync(join(cwd, 'data', file), 'utf8'));
  writeFileSync(cache, JSON.stringify(state));
  const before = snapshot();
  const run = (...args: string[]) =>
    spawnSync(process.execPath, ['--import', 'tsx', ...args], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, RATTLE_UPSTREAM: ROOT },
    });
  const allFiles = () =>
    readdirSync(cwd, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
      .map((path) => [path, readFileSync(path)]);
  const original = allFiles();
  const refused = run('scripts/harvest/collect.mts', '--review-retire', promotion.fingerprint);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /checked declaration.*separate review/i);
  assert.deepEqual(allFiles(), original);
  const result = run('scripts/harvest/collect.mts', '--review-retire', key);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(snapshot(), before);
  const [entry] = JSON.parse(readFileSync(retired, 'utf8'));
  assert.equal(entry.fingerprint, key);
  assert.equal(entry.reason, 'no witnesses found in a complete scan');
  assert.match(entry.date, /^\d{4}-\d{2}-\d{2}/);
  assert.equal(entry.scan.through, state.since);
  assert.deepEqual(JSON.parse(run('scripts/harvest/numbers.mts').stdout).retired, [key]);
  const search = () =>
    JSON.stringify(
      JSON.parse(run('cli/cli.mts', 'find', '--json', 'tactic.either').stdout).results,
    );
  assert.doesNotMatch(search(), /tactic.either/);
  const { source, statement } = row;
  record(
    state,
    { repo: source.repo, pushed: state.since },
    {
      commit: source.commit,
      files: 1,
      skipped: [],
      candidates: [
        { fingerprint: key, source, statement, proof: queueWitnesses(tactic)[0].proof, length: 1 },
      ],
    },
  );
  writeFileSync(cache, JSON.stringify(state));
  writeFileSync(
    join(cwd, 'mock.mjs'),
    `
    globalThis.fetch = async url => {
      if (url.includes("search/")) return Response.json({ items: [], total_count: 0, incomplete_results: false });
      if (url.endsWith("commits/HEAD")) {
        console.log("read HEAD");
        if (process.env.CONFIRM) return new Response("${source.commit}");
      }
      return new Response(null, { status: 404 });
    };
  `,
  );
  const scan = (confirm: boolean, ...args: string[]) => {
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', '--import', './mock.mjs', 'scripts/harvest/collect.mts', ...args],
      {
        cwd,
        encoding: 'utf8',
        env: {
          ...process.env,
          RATTLE_UPSTREAM: ROOT,
          GITHUB_TOKEN: 'fixture',
          CONFIRM: confirm ? 'yes' : '',
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const retry = ['--retry', source.repo];
  for (const args of [[], retry, retry]) {
    const output = scan(false, ...args);
    assert.match(output, /read HEAD/);
    assert.match(output, /Harvest partial/);
    assert.deepEqual(readJson(retired), [entry]);
    assert.deepEqual(readJson(join(cwd, '.cache/harvest-review.json')), []);
  }
  assert.doesNotMatch(scan(true), /read HEAD/);
  assert.deepEqual(readJson(retired), [entry]);
  assert.match(scan(true, ...retry), /unchanged: 1/);
  assert.deepEqual(readJson(retired), []);
  assert.deepEqual(snapshot(), before);
  assert.match(search(), /tactic.either/);
  assert.equal(
    JSON.parse(readFileSync(join(cwd, '.cache/harvest-review.json'), 'utf8'))[0].fingerprint,
    key,
  );
  state.discovered = true;
  writeFileSync(cache, JSON.stringify(state));
  const live = allFiles();
  assert.match(run('scripts/harvest/collect.mts', '--review-retire', key).stderr, /still present/);
  assert.match(
    run(
      'scripts/harvest/collect.mts',
      '--review-retire',
      key,
      '--extraction-change',
      'Changed rule',
    ).stderr,
    /still present/,
  );
  assert.deepEqual(allFiles(), live);
});

test('weekly discovery revives an offline proof once and ignores a later push with the same proof', (t) => {
  const cwd = fixture(t);
  const row = tactic;
  const before = readFileSync(join(cwd, 'data/queue.jsonl'));
  const retired = join(cwd, 'data/review-retirements.json');
  writeFileSync(retired, JSON.stringify([retirement(row)]));
  writeFileSync(join(cwd, 'proof.antt'), scratchModule(answerCard(row, new Map())));
  writeFileSync(
    join(cwd, 'mock.mjs'),
    `
    globalThis.fetch = async url => url.includes("search/") ?
      Response.json({ items: [{ full_name: "returning/proof", private: false, pushed_at: "2026-12-20T00:00:00Z" }],
        total_count: 1, incomplete_results: false }) : new Response(null, { status: 404 });
  `,
  );
  // Supply one blob to the real tree scanner without cloning a remote repository.
  writeFileSync(
    join(cwd, 'git'),
    `#!/bin/sh
case "$1 $2" in
  "rev-parse --show-toplevel") pwd -P; cat "$(dirname "$0")/UPSTREAM" ;;
  "rev-parse HEAD") cat "$(dirname "$0")/UPSTREAM" ;;
  "diff --name-only"|"ls-tree -rz") ;;
  "-c core.hooksPath=/dev/null")
    echo "$https_proxy $HTTPS_PROXY $no_proxy $NO_PROXY $GITHUB_TOKEN" > "$(dirname "$0")/clone-env" ;;
  "for-each-ref "*|"rev-parse --verify") cat "$(dirname "$0")/revision" ;;
  "ls-tree -rlz") printf '100644 blob ${'b'.repeat(40)} 500\\tproof.antt\\0' ;;
  "cat-file blob") cat "$(dirname "$0")/proof.antt" ;;
  *) exit 1 ;;
esac
`,
    { mode: 0o755 },
  );
  const collect = (...args: string[]) =>
    spawnSync(
      process.execPath,
      ['--import', 'tsx', '--import', './mock.mjs', 'scripts/harvest/collect.mts', ...args],
      {
        cwd,
        encoding: 'utf8',
        env: {
          ...process.env,
          RATTLE_UPSTREAM: cwd,
          GITHUB_TOKEN: 'fixture',
          PATH: `${cwd}:/usr/bin`,
          https_proxy: 'lower',
          HTTPS_PROXY: 'upper',
          no_proxy: 'local',
          NO_PROXY: 'internal',
        },
      },
    );
  mkdirSync(join(cwd, 'clones/returning__proof'), { recursive: true });
  writeFileSync(
    join(cwd, 'sample.json'),
    JSON.stringify([{ repo: 'returning/proof', pushed: initial().since, rev: row.source.commit }]),
  );
  writeFileSync(join(cwd, 'revision'), row.source.commit);
  const seed = collect('--seed', cwd);
  assert.equal(seed.status, 0, seed.stderr);
  assert.equal(
    readJson<ReturnType<typeof initial>>(join(cwd, '.cache/harvest.json')).seen['returning/proof']
      .candidates.length,
    1,
  );
  assert.equal(readJson<Witness[]>(retired).length, 1);
  const run = collect('--weekly');
  assert.equal(run.status, 0, run.stderr);
  assert.equal(readFileSync(join(cwd, 'clone-env'), 'utf8'), 'lower upper local internal \n');
  assert.deepEqual(readJson(retired), []);
  const evidence = readJson<Witness[]>(join(cwd, '.cache/harvest-review.json'));
  assert.equal(evidence.length, 1);
  assert.equal(evidence[0].fingerprint, row.fingerprint);
  assert.equal(evidence[0].source.repo, 'returning/proof');
  const path = join(cwd, 'data/harvest-witnesses.json');
  const saved = readJson<Witness[]>(path);
  assert.equal(saved.length, 1);
  writeFileSync(join(cwd, 'revision'), '9'.repeat(40));
  const again = collect('--weekly');
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /cloned: 1/);
  assert.deepEqual(readJson(path), saved);
  assert.deepEqual(readJson(join(cwd, '.cache/harvest-review.json')), []);
  assert.deepEqual(readFileSync(join(cwd, 'data/queue.jsonl')), before);
});

test('a multi-batch review keeps each witness once when the third owner becomes the selected source', (t) => {
  const cwd = fixture(t);
  copyRecords(ROOT, cwd);
  const queue = join(cwd, 'data/queue.jsonl');
  const extras = join(cwd, 'data/harvest-witnesses.json');
  const write = (path: string, rows: unknown) =>
    writeFileSync(path, `${JSON.stringify(rows, null, 2)}\n`);
  const committed = records<Queued>(queue);
  const unrelated = {
    ...queueWitnesses(tactic)[0],
    source: { ...tactic.source, repo: 'extra/repo' },
  };
  write(extras, [unrelated]);
  const render = renderer(cwd);
  const fingerprint = 'f'.repeat(64);
  const state = initial();
  state.discovered = true;
  const owners = ['a', 'b', 'c'].map((owner, i) => ({
    fingerprint,
    proof: owner.repeat(64),
    length: 3 - i,
    statement: 'permitted'.repeat(128),
    source: {
      repo: `${owner}/repo`,
      commit: owner.repeat(40),
      path: 'Test.antt',
      line: 1,
      licence: 'MIT',
    },
  }));
  function batch(scan: typeof owners) {
    for (const candidate of scan) {
      const { repo, commit } = candidate.source;
      record(
        state,
        { repo, pushed: state.since },
        { commit, files: 1, skipped: [], candidates: [candidate] },
      );
    }
    const proposal = propose(records<Queued>(queue), readJson(extras), group(scan, []), scan);
    writeRecords(queue, proposal.rows);
    write(extras, proposal.witnesses);
    write(join(cwd, '.cache/harvest.json'), state);
    return proposal;
  }
  function refresh() {
    const result = runTool(cwd, 'scripts/harvest/numbers.mts', '--refresh');
    assert.equal(result.status, 0, result.stderr);
    const body = render();
    assert.equal(body.status, 0, body.stderr);
  }
  function update() {
    const result = runTool(cwd, 'scripts/harvest/collect.mts', '--review-update', fingerprint);
    assert.equal(result.status, 0, result.stderr);
    refresh();
    const rows = records<Queued>(queue);
    assert.deepEqual(rows.slice(0, -1), committed);
    assert.equal(rows.at(-1)!.source.repo, 'c/repo');
    return queueWitnesses(rows.at(-1)!);
  }
  batch(owners.slice(0, 2));
  assert.equal(batch(owners).witnesses.length, 2);
  refresh();
  assert.deepEqual(update().map(witnessKey).sort(), owners.map(witnessKey).sort());
  assert.deepEqual(readJson(extras), [unrelated]);
  assert.deepEqual(batch(owners).evidence, []);

  const latest = owners.map((row) => ({
    ...row,
    source: { ...row.source, commit: `1${row.source.commit.slice(1)}`, line: 5 },
  }));
  latest[2].proof = 'd'.repeat(64);
  batch(latest);
  latest[2].source = { ...latest[2].source, commit: '2'.repeat(40), line: 8 };
  assert.deepEqual(batch(latest).evidence, []);
  const original = update();
  assert.deepEqual(original.map(witnessKey).sort(), latest.map(witnessKey).sort());
  const saved = readJson<Witness[]>(extras);
  assert.deepEqual(saved.map(witnessKey), [unrelated, owners[2]].map(witnessKey));
  assert.deepEqual(batch(latest).evidence, []);

  // Let the displaced proof reach the extras file, then fail the larger queue write.
  latest[1].proof = 'e'.repeat(64);
  latest[1].source = { ...latest[1].source, commit: '3'.repeat(40) };
  batch(latest);
  const before = readFileSync(queue);
  // Allow the Git snapshot to fit. The appended row spans more than one extra KiB.
  const limit = Math.ceil(statSync(join(cwd, 'base/data/queue.jsonl')).size / 1024);
  const interrupted = spawnSync(
    'bash',
    [
      '-ec',
      `trap "" XFSZ; ulimit -f ${limit}; exec "$@"`,
      'bash',
      process.execPath,
      '--import',
      'tsx',
      'scripts/harvest/collect.mts',
      '--review-update',
      fingerprint,
    ],
    {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, RATTLE_UPSTREAM: ROOT, PATH: `${cwd}:/usr/bin` },
    },
  );
  assert.equal(interrupted.status, 1, interrupted.stderr);
  assert.match(interrupted.stderr, /EFBIG/);
  assert.deepEqual(readFileSync(queue), before);
  const displaced = original.find((w) => w.source.repo === 'b/repo')!;
  assert.deepEqual(readJson(extras), [...saved, displaced]);
  assert.deepEqual(update().map(witnessKey).sort(), latest.map(witnessKey).sort());
  assert.deepEqual(readJson(extras), [...saved, displaced]);
  assert.deepEqual(batch(latest).evidence, []);

  // The same digest at another line is not an exact replay.
  writeFileSync(queue, before);
  write(extras, [...saved, { ...displaced, source: { ...displaced.source, line: 9 } }]);
  assert.match(
    runTool(cwd, 'scripts/harvest/collect.mts', '--review-update', fingerprint).stderr,
    /Duplicate harvest witness/,
  );
});

test('a complete local review can update a withheld row only before its first commit', (t) => {
  const cwd = fixture(t);
  const queue = join(cwd, 'data/queue.jsonl');
  writeFileSync(
    join(cwd, 'git'),
    `#!/bin/sh
case "$1 $2" in
  "show HEAD:data/queue.jsonl") cat original ;;
  "show HEAD:data/harvest-witnesses.json") echo "[]" ;;
  *) exec /usr/bin/git "$@" ;;
esac
`,
    { mode: 0o755 },
  );
  writeRecords(join(cwd, 'original'), []);
  const state = initial();
  const fingerprint = 'f'.repeat(64);
  const sources = ['a', 'b'].map((owner) => ({
    repo: `${owner}/repo`,
    commit: owner.repeat(40),
    line: 1,
    path: 'Test.antt',
    licence: 'MIT',
  }));
  const row = {
    fingerprint,
    source: { ...sources[0], licence: null },
    status: 'link-only',
    statement: null,
    owners: 2,
    witnesses: sources.slice(1),
    proofs: ['0'.repeat(64), '1'.repeat(64)],
  };
  writeRecords(queue, [row]);
  writeRecords(join(cwd, 'data/queue-proofs.jsonl'), []);
  for (const [i, source] of sources.entries()) {
    record(
      state,
      { repo: source.repo, pushed: state.since },
      {
        commit: source.commit,
        files: 1,
        skipped: [],
        candidates: [
          {
            source,
            fingerprint,
            length: i + 1,
            proof: String(i).repeat(64),
            statement: 'permitted',
          },
        ],
      },
    );
  }
  const run = (...args: string[]) => {
    writeFileSync(join(cwd, '.cache/harvest.json'), JSON.stringify(state));
    return spawnSync(
      process.execPath,
      ['--import', 'tsx', 'scripts/harvest/collect.mts', ...args, '--review-update', fingerprint],
      {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, RATTLE_UPSTREAM: ROOT, PATH: `${cwd}:/usr/bin` },
      },
    );
  };
  assert.match(run().stderr, /complete scan/);
  state.discovered = true;
  assert.notEqual(run('--weekly').status, 0);
  assert.deepEqual(records<Queued>(queue), [row]);
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(records<Queued>(queue)[0].statement, 'permitted');
  cpSync(queue, join(cwd, 'original'));
  assert.match(run().stderr, /committed queue row/);
});

test('fixed-list recovery reads a push before the new cursor and retains unresolved witnesses', (t) => {
  const cwd = fixture(t);
  const repo = 'ari92p/rattle-arm64';
  const row = {
    ...tactic,
    witnesses: [],
    proofs: ['a'.repeat(64)],
    source: { ...tactic.source, repo },
  };
  writeRecords(join(cwd, 'data/queue.jsonl'), [row]);
  writeRecords(join(cwd, 'data/queue-proofs.jsonl'), []);
  const cache = join(cwd, '.cache/harvest.json');
  const state = initial();
  state.since = '2026-12-19T00:00:00Z';
  record(
    state,
    { repo, pushed: '2026-12-18T00:00:00Z' },
    { commit: 'a'.repeat(40), files: 0, skipped: [], candidates: [] },
  );
  writeFileSync(cache, JSON.stringify(state));
  writeFileSync(
    join(cwd, 'mock.mjs'),
    `
    globalThis.fetch = async url => {
      if (url.includes("search/")) return Response.json({ items: [], total_count: 0, incomplete_results: false });
      if (url.endsWith("commits/HEAD")) {
        console.log("read HEAD");
        return new Response("a".repeat(40));
      }
      if (url.endsWith("${repo}")) {
        if (process.env.FAIL) return new Response(null, { status: Number(process.env.FAIL) });
        return Response.json({ full_name: "${repo}", pushed_at: "2026-12-20T00:00:00Z", private: false });
      }
      return new Response(null, { status: 404 });
    };
  `,
  );
  const run = (fail?: string, ...args: string[]) =>
    spawnSync(
      process.execPath,
      ['--import', 'tsx', '--import', './mock.mjs', 'scripts/harvest/collect.mts', ...args],
      {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, RATTLE_UPSTREAM: ROOT, GITHUB_TOKEN: 'fixture', FAIL: fail },
      },
    );
  for (const status of ['403', '404']) {
    const result = run(status);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Harvest partial/);
    assert.match(run(undefined, '--review-retire', row.fingerprint).stderr, /complete scan/);
  }
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /read HEAD/);
  assert.match(result.stdout, /Harvest complete/);
  assert.equal(readJson<typeof state>(cache).seen[repo].pushed, '2026-12-20T00:00:00Z');
});

test('invalid timestamps never replace a valid checkpoint or seed an unreadable one', (t) => {
  const cwd = fixture(t);
  const cache = join(cwd, '.cache/harvest.json');
  const pushed = '2026-12-18T00:00:00.000Z';
  const repo = 'a/test';
  const rev = readFileSync(join(cwd, 'UPSTREAM'), 'utf8').trim();
  mkdirSync(join(cwd, 'clones'));
  symlinkSync(ROOT, join(cwd, 'clones/a__test'));
  writeFileSync(join(cwd, 'sample.json'), JSON.stringify([{ repo, pushed, rev }]));
  writeFileSync(
    join(cwd, 'mock.mjs'),
    `
    globalThis.fetch = async url => url.includes("search/") ? Response.json({
      items: [{ full_name: "${repo}", private: false, pushed_at: "${pushed}" }],
      total_count: 1, incomplete_results: false
    }) : new Response(null, { status: 404 });
  `,
  );
  const run = (...args: string[]) =>
    spawnSync(
      process.execPath,
      ['--import', 'tsx', '--import', './mock.mjs', 'scripts/harvest/collect.mts', ...args],
      {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, RATTLE_UPSTREAM: ROOT, GITHUB_TOKEN: 'fixture' },
      },
    );
  assert.notEqual(run('--seed', cwd).status, 0);
  assert.throws(() => readFileSync(cache), /ENOENT/);
  const state = initial();
  record(
    state,
    { repo, pushed: state.since },
    { commit: rev, files: 0, skipped: [], candidates: [] },
  );
  const before = JSON.stringify(state);
  writeFileSync(cache, before);
  assert.notEqual(run().status, 0);
  assert.equal(readFileSync(cache, 'utf8'), before);
});

test('a slow clock blocks future retirement reviews but still loads the snapshot in CLI and MCP', async (t) => {
  const cwd = fixture(t, letters);
  const path = join(cwd, 'data/review-retirements.json');
  const entry = retirement(letters);
  entry.date = '2026-12-22T10:16:28Z';
  entry.scan.through = '2026-12-21T18:25:37Z';
  writeFileSync(path, JSON.stringify([entry]));
  writeFileSync(join(cwd, 'clock.mjs'), 'Date.now = () => Date.parse("2026-12-22T10:16:27Z");');
  const args = ['--import', 'tsx', '--import', './clock.mjs'];
  const run = (...command: string[]) =>
    spawnSync(process.execPath, [...args, ...command], { cwd, encoding: 'utf8' });
  assert.notEqual(run('scripts/harvest/numbers.mts', '--refresh').status, 0);
  const find = () => run('cli/cli.mts', 'find', '--json', 'length,take');
  const hits = find();
  assert.equal(hits.status, 0, hits.stderr);
  assert.equal(JSON.parse(hits.stdout).results[0].id, 'native.List.take-length');
  const id = 'tactic.some-letters';
  const hidden = run('cli/cli.mts', 'find', '--json', id);
  assert.equal(hidden.status, 1, hidden.stderr);
  assert.deepEqual(JSON.parse(hidden.stdout).results, []);

  const client = new Client({ name: 'snapshot-test', version: '1' });
  t.after(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [...args, 'cli/cli.mts', 'mcp'],
      cwd,
    }),
  );
  assert.equal((await client.callTool({ name: 'show_lemma', arguments: { id } })).isError, true);
  assert.ok(
    !(await client.callTool({ name: 'show_lemma', arguments: { id: 'native.List.take-length' } }))
      .isError,
  );

  writeFileSync(path, JSON.stringify([{ ...entry, date: '2026-12-20T00:00:00Z' }]));
  assert.notEqual(find().status, 0, 'consumers still reject a cursor later than retirement');
});

test('MCP hides retired ids and nested applications while keeping their declarations', async (t) => {
  const cwd = fixture(t);
  const application = reviewedAnswers().find((row) => row.answer?.target)!;
  writeFileSync(
    join(cwd, 'data/review-retirements.json'),
    JSON.stringify([tactic, application].map(retirement)),
  );
  const client = new Client({ name: 'retirement-test', version: '1' });
  t.after(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'cli/cli.mts', 'mcp'],
      cwd,
    }),
  );
  for (const name of ['show_lemma']) {
    assert.equal(
      (await client.callTool({ name, arguments: { id: 'tactic.either' } })).isError,
      true,
    );
    const target = await client.callTool({ name, arguments: { id: application.answer!.target } });
    assert.ok(!target.isError);
    assert.ok(!JSON.stringify(target.structuredContent).includes(application.fingerprint));
  }
  const result = await client.callTool({
    name: 'find_lemma',
    arguments: { query: 'tactic.either' },
  });
  assert.deepEqual(CallToolResultSchema.parse(result).structuredContent?.results, []);
});

test('overlapping searches retain the latest push and cannot clear a failed lookup', (t) => {
  const cwd = fixture(t);
  const repo = 'wcygan/rattle';
  const old = '2026-12-19T00:00:00Z';
  const recent = '2026-12-20T00:00:00Z';
  const row = {
    ...tactic,
    witnesses: [],
    proofs: ['a'.repeat(64)],
    source: { ...tactic.source, repo },
  };
  writeRecords(join(cwd, 'data/queue.jsonl'), [row]);
  writeRecords(join(cwd, 'data/queue-proofs.jsonl'), []);
  const cache = join(cwd, '.cache/harvest.json');
  const state = initial();
  state.since = old;
  record(
    state,
    { repo, pushed: old },
    { commit: 'a'.repeat(40), files: 0, skipped: [], candidates: [] },
  );
  writeFileSync(
    join(cwd, 'mock.mjs'),
    `
    const pushes = JSON.parse(process.env.PUSHES);
    globalThis.fetch = async url => {
      if (url.includes("search/")) {
        const pushed_at = pushes.shift();
        const items = pushed_at ? [{ full_name: pushed_at === "${old}" ? "${repo.toUpperCase()}" : "${repo}",
          private: false, pushed_at }] : [];
        return Response.json({ items, total_count: items.length, incomplete_results: false });
      }
      return new Response(null, { status: 404 });
    };
  `,
  );
  for (const pushes of [[recent, old], [old, recent], [old]]) {
    state.lookups = pushes.length === 1 ? [repo.toUpperCase()] : [];
    writeFileSync(cache, JSON.stringify(state));
    const run = (...args: string[]) =>
      spawnSync(
        process.execPath,
        ['--import', 'tsx', '--import', './mock.mjs', 'scripts/harvest/collect.mts', ...args],
        {
          cwd,
          encoding: 'utf8',
          env: {
            ...process.env,
            RATTLE_UPSTREAM: ROOT,
            GITHUB_TOKEN: 'fixture',
            PUSHES: JSON.stringify(pushes),
          },
        },
      );
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Harvest partial/);
    const saved = readJson<typeof state>(cache);
    if (pushes.length === 1) {
      assert.deepEqual(saved.lookups, [repo]);
    } else {
      assert.deepEqual(
        saved.pending.map((p) => [p.repo, p.pushed, p.failures]),
        [[repo, recent, 1]],
      );
    }
    assert.match(run('--review-retire', row.fingerprint).stderr, /complete scan/);
  }
});

test('a failed manual retry starts quarantine at the attempt time without advancing discovery', (t) => {
  const cwd = fixture(t);
  const repo = 'old/repo';
  const cache = join(cwd, '.cache/harvest.json');
  const since = '2026-12-19T00:00:00Z';
  const now = '2027-01-19T00:00:00Z';
  writeFileSync(
    cache,
    JSON.stringify({
      ...initial(),
      since,
      pending: [{ repo, pushed: since, failures: 2, lastAttempt: since }],
      seen: {
        [repo]: {
          commit: 'a'.repeat(40),
          pushed: initial().since,
          files: 0,
          candidates: [],
          skipped: [],
        },
      },
    }),
  );
  writeFileSync(
    join(cwd, 'mock.mjs'),
    `
    Date.now = () => Date.parse("${now}");
    globalThis.fetch = async url => url.includes("search/") ?
      Response.json({ items: [], total_count: 0, incomplete_results: false }) : new Response(null, { status: 404 });
  `,
  );
  const run = (...args: string[]) => {
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', '--import', './mock.mjs', 'scripts/harvest/collect.mts', ...args],
      {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, RATTLE_UPSTREAM: ROOT, GITHUB_TOKEN: 'fixture' },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    return readJson<ReturnType<typeof initial>>(cache);
  };
  const failed = run('--retry', repo);
  assert.equal(failed.since, since);
  assert.equal(failed.pending[0].lastAttempt, now);
  assert.equal(failed.pending[0].retryAfter, '2027-02-16T00:00:00Z');
  const next = run();
  assert.equal(next.since, now);
  assert.ok(!('baseline' in next));
  assert.deepEqual(next.pending, failed.pending);
});

test('retirement at a witness revision requires a recorded extraction change', (t) => {
  const cwd = fixture(t, letters);
  const path = join(cwd, 'data/review-retirements.json');
  const entry = retirement(letters);
  const { source, fingerprint } = letters;
  const run = (...args: string[]) =>
    spawnSync(process.execPath, ['--import', 'tsx', ...args], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, RATTLE_UPSTREAM: ROOT },
    });
  const refresh = () => run('scripts/harvest/numbers.mts', '--refresh');
  const extra = { ...source, repo: 'extra/r', commit: 'e'.repeat(40) };
  const heads: Record<string, string | null> = entry.scan.heads;
  for (const witness of [
    source,
    letters.witnesses[0],
    extra,
    { ...extra, commit: source.commit },
  ]) {
    if (witness === extra) {
      writeFileSync(
        join(cwd, 'data/harvest-witnesses.json'),
        JSON.stringify([{ fingerprint, source: extra, proof: 'e'.repeat(64) }]),
      );
      entry.scan.repositoriesSeen++;
    }
    heads[witness.repo.toLowerCase()] = witness.commit;
    writeFileSync(path, JSON.stringify([entry]));
    const refused = refresh();
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /witness revision/);
    heads[witness.repo.toLowerCase()] = null;
  }
  heads[source.repo] = 'f'.repeat(40);
  writeFileSync(path, JSON.stringify([entry]));
  assert.equal(refresh().status, 0);
  heads[source.repo] = source.commit;
  writeFileSync(path, JSON.stringify([{ ...entry, extractionChange: '  ' }]));
  assert.notEqual(refresh().status, 0);
  writeFileSync(path, '[]');
  const state = initial();
  state.discovered = true;
  for (const [repo, commit] of Object.entries(heads)) {
    record(state, { repo, pushed: state.since }, { commit, files: 0, skipped: [], candidates: [] });
  }
  writeFileSync(join(cwd, '.cache/harvest.json'), JSON.stringify(state));
  const retire = (...args: string[]) =>
    run('scripts/harvest/collect.mts', '--review-retire', fingerprint, ...args);
  assert.match(retire().stderr, /witness revision/);
  assert.notEqual(retire('--extraction-change', '  ').status, 0);
  assert.deepEqual(readJson(path), []);
  const note = 'The scanner now excludes generated declarations.';
  const result = retire('--extraction-change', note);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readJson<{ extractionChange: string }[]>(path)[0].extractionChange, note);
  assert.equal(refresh().status, 0);
});

test('count refresh rejects incomplete retirements and checks every recorded witness repo', (t) => {
  const cwd = fixture(t);
  const entry = retirement(tactic);
  const path = join(cwd, 'data/review-retirements.json');
  const refresh = (data: unknown) => {
    writeFileSync(path, JSON.stringify([data]));
    return spawnSync(
      process.execPath,
      ['--import', 'tsx', 'scripts/harvest/numbers.mts', '--refresh'],
      { cwd, encoding: 'utf8' },
    );
  };
  const { scan } = entry;
  for (const invalid of [
    { fingerprint: entry.fingerprint },
    { ...entry, date: '2099-01-01T00:00:00Z' },
    { ...entry, reason: 'other' },
    { ...entry, scan: { ...scan, through: '2026-12-20T00:00:00Z' } },
    { ...entry, scan: { ...scan, repositoriesSeen: 1 } },
    { ...entry, scan: { ...scan, heads: { 'one/r': 'bad' } } },
    { ...entry, scan: { ...scan, heads: { 'one/r': null } } },
  ]) {
    assert.notEqual(refresh(invalid).status, 0);
  }
  assert.equal(refresh(entry).status, 0);
  writeFileSync(
    join(cwd, 'data/harvest-witnesses.json'),
    JSON.stringify([
      { ...queueWitnesses(tactic)[0], source: { ...tactic.source, repo: 'extra/r' } },
    ]),
  );
  assert.notEqual(refresh(entry).status, 0);
  scan.heads['extra/r'] = null;
  scan.repositoriesSeen++;
  assert.equal(refresh(entry).status, 0);
});

test('two weekly scans append new lines once and preserve all earlier queue and proof bytes', (t) => {
  const cwd = fixture(t);
  copyRecords(ROOT, cwd);
  const queue = join(cwd, 'data/queue.jsonl');
  const digests = join(cwd, 'data/queue-proofs.jsonl');
  // Valid existing JSONL may have whitespace that reserialization would discard.
  writeFileSync(queue, readFileSync(queue, 'utf8').replace('{', '{ '));
  const prefix = readFileSync(queue);
  const proofs = readFileSync(digests);
  const count = records(queue).length;
  writeFileSync(
    join(cwd, 'mock.mjs'),
    `
    const items = ["a/proof", "b/proof"].map(full_name =>
      ({ full_name, private: false, pushed_at: "2026-12-20T00:00:00Z" }));
    globalThis.fetch = async url => url.includes("search/") ?
      Response.json({ items, total_count: 2, incomplete_results: false }) :
      Response.json({ full_name: url.split("repos/")[1], private: false, pushed_at: "2026-12-16T00:00:00Z" });
  `,
  );
  for (const [owner, proof] of [
    ['a', 'refl'],
    ['b', 'grind'],
  ]) {
    writeFileSync(
      join(cwd, `${owner}.antt`),
      [
        '-- SPDX-License-Identifier: MIT',
        'from RattleGenerated.Prelude use \u2115, \u25cc+\u25cc, \u25cc\u2261\u25cc, refl',
        ...[731, 732].flatMap((n) => [
          `pub offset${n} : (n : \u2115) \u2192 n + ${n} \u2261 n + ${n}`,
          `offset${n} n = ${proof}`,
        ]),
        '',
      ].join('\n'),
    );
  }
  writeFileSync(
    join(cwd, 'git'),
    `#!/bin/sh
case "$1 $2" in
  "-c core.hooksPath=/dev/null")
    case "$8" in */a/proof.git) echo a ;; */b/proof.git) echo b ;; *) exit 1 ;; esac > "$9/owner" ;;
  "for-each-ref "*|"rev-parse --verify") printf '%040d\\n' 0 | tr 0 "$(cat owner)" ;;
  "ls-tree -rlz") printf '100644 blob ${'b'.repeat(40)} 500\\tproof.antt\\0' ;;
  "cat-file blob") cat "$(dirname "$0")/$(cat owner).antt" ;;
  *) exec /usr/bin/git "$@" ;;
esac
`,
    { mode: 0o755 },
  );
  function scan(locations: number) {
    const result = runTool(
      cwd,
      '--import',
      './mock.mjs',
      'scripts/harvest/collect.mts',
      '--weekly',
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp(`Harvest complete additional locations ${locations}`));
    assert.equal(records(queue).length, count + 2);
    assert.deepEqual(readFileSync(digests), proofs);
    return readFileSync(queue);
  }
  const first = scan(4);
  assert.deepEqual(first.subarray(0, prefix.length), prefix);
  assert.deepEqual(scan(0), first);
});
