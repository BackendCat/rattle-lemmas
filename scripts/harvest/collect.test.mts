import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { Kind, Licence } from '../../cli/catalog/card.mts';
import { records, writeRecords } from '../../cli/catalog/jsonl.mts';
import { readAllCards } from '../../cli/catalog/read-index.mts';
import type { Retirement } from '../../cli/catalog/retirements.mts';
import { ToolName } from '../../cli/mcp/server.mts';
import { ROOT, readJson } from '../../cli/paths.mts';
import { connect, expectOk, tempDir } from '../../cli/testing.mts';
import { answerCard, scratchModule } from '../index/answers.mts';
import { writeJson } from '../shared/json.mts';
import { type Candidate, FamilyStatus, group, type Queued } from './candidates.mts';
import { validateState } from './checkpoint.mts';
import { stamp } from './github.mts';
import {
  propose,
  type QueueEvidence,
  queueWitnesses,
  readBaseline,
  reviewedAnswers,
  type Witness,
  witnessKey,
} from './review.mts';
import { readPromoted, reviewedId } from './reviewed-families.mts';
import { type HarvestResult, initial, record, type State } from './state.mts';
import { EMPTY_SCAN } from './test-support.mts';

const COLLECT = 'scripts/harvest/collect.mts';
const NUMBERS = 'scripts/harvest/numbers.mts';

const eitherAnswer = answerNamed('either');
const lettersAnswer = answerNamed('some-letters');
const promotedCard = readAllCards().find((card) => card.id === reviewedId('elem.at_dropped'))!;
const otherOwner = {
  repo: 'second/fixture',
  path: 'Second.antt',
  commit: 'b'.repeat(40),
  line: 1,
  licence: null,
};
const promotedRow: Queued = {
  fingerprint: promotedCard.fingerprint,
  statement: promotedCard.statement,
  source: promotedCard.sources[0],
  witnesses: [otherOwner],
  proofs: ['a'.repeat(64), 'b'.repeat(64)],
  owners: 2,
  status: FamilyStatus.NEW,
};

function answerNamed(name: string) {
  return reviewedAnswers().find((row) => row.answer?.name === name)!;
}

function retirement(row: Queued): Retirement {
  const heads = Object.fromEntries(
    [row.source, ...row.witnesses].map((source) => [source.repo.toLowerCase(), null]),
  );
  return {
    fingerprint: row.fingerprint,
    date: '2026-12-19T00:00:00Z',
    reason: 'no witnesses found in a complete scan',
    scan: { through: initial().since, repositoriesSeen: Object.keys(heads).length, heads },
  };
}

function fixture(t: TestContext, answer = eitherAnswer) {
  const cwd = tempDir(t, 'harvest-');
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
  mkdirSync(join(cwd, 'data/harvest'), { recursive: true });
  mkdirSync(join(cwd, 'data/review'));
  for (const path of ['data/index', 'node_modules']) {
    symlinkSync(join(ROOT, path), join(cwd, path), 'dir');
  }
  for (const file of ['review/families.jsonl', 'harvest/baseline.json']) {
    cpSync(join(ROOT, 'data', file), join(cwd, 'data', file));
  }

  const proofs = queueWitnesses(answer).map((witness) => witness.proof);
  writeRecords(join(cwd, 'data/harvest/queue-proofs.jsonl'), [
    { fingerprint: answer.fingerprint, proofs },
  ]);
  writeRecords(join(cwd, 'data/review/answers.jsonl'), [answer]);
  writeRecords(join(cwd, 'data/harvest/queue.jsonl'), [answer, promotedRow]);
  writeJson(join(cwd, 'data/review/promoted.json'), [promotedCard]);
  writeJson(join(cwd, 'data/harvest/witnesses.json'), []);
  writeJson(join(cwd, 'data/harvest/retirements.json'), []);
  writeJson(join(cwd, 'data/harvest/summary.json'), {
    scan: { repositoriesSeen: 0, pending: 0, missed: 0 },
    families: 2,
    outcomes: {},
  });
  writeFileSync(join(cwd, 'UPSTREAM'), execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT }));
  mockFetch(cwd, 'throw new Error("Unexpected request")');
  return cwd;
}

function copyRecords(from: string, to: string) {
  for (const directory of ['data/harvest', 'data/review']) {
    cpSync(join(from, directory), join(to, directory), { recursive: true });
  }
}

function readData(cwd: string, files: string[]) {
  return files.map((file) => readFileSync(join(cwd, 'data', file), 'utf8'));
}

function allFiles(cwd: string) {
  return readdirSync(cwd, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort()
    .map((path) => [path, readFileSync(path)]);
}

function readEvidence(cwd: string) {
  return readJson<QueueEvidence[]>(join(cwd, '.cache/harvest-review.json'));
}

/** A git script in the fixture stands in for the real program. */
function runTool(cwd: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  return spawnSync(process.execPath, ['--import', 'tsx', ...args], {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      RATTLE_UPSTREAM: ROOT,
      GITHUB_TOKEN: 'fixture',
      PATH: `${cwd}:/usr/bin`,
      ...env,
    },
  });
}

function collect(cwd: string, args: string[] = [], env: NodeJS.ProcessEnv = {}) {
  return runTool(cwd, ['--import', './mock.mjs', COLLECT, ...args], env);
}

function refreshNumbers(cwd: string) {
  return runTool(cwd, [NUMBERS, '--refresh']);
}

const emptySearch = 'Response.json({ items: [], total_count: 0, incomplete_results: false })';
const notFound = 'new Response(null, { status: 404 })';
const oldRepository =
  'Response.json({ full_name: url.split("repos/")[1], private: false, pushed_at: "2026-12-16T00:00:00Z" })';

function mockFetch(cwd: string, body: string) {
  writeFileSync(join(cwd, 'mock.mjs'), `globalThis.fetch = async url => {\n${body}\n};\n`);
}

/** Returns the Node arguments that keep the time at one moment. */
function stopClock(cwd: string, now: string) {
  writeFileSync(join(cwd, 'clock.mjs'), `Date.now = () => Date.parse("${now}");\n`);
  return ['--import', './clock.mjs'];
}

function writeGit(cwd: string, script: string) {
  writeFileSync(join(cwd, 'git'), `#!/bin/sh\n${script}`, { mode: 0o755 });
}

for (const { name, status, count, kind, applied, proof } of [
  {
    name: 'either',
    status: FamilyStatus.TACTIC,
    count: 1,
    kind: Kind.TACTIC,
    applied: { upstream: 0, registry: 0 },
    proof: 'grind',
  },
  {
    name: 'at_shift',
    status: FamilyStatus.UPSTREAM,
    count: 1,
    kind: Kind.RATTLE,
    applied: { upstream: 1, registry: 0 },
    proof: 'grind (at_offset)',
  },
  {
    name: 'get-or-of',
    status: FamilyStatus.REGISTRY,
    // The promoted row of the fixture counts here as well.
    count: 2,
    kind: Kind.RATTLE_LEMMAS,
    applied: { upstream: 0, registry: 1 },
    proof: 'grind (get_or-of-get_elem?)',
  },
]) {
  test(`a frozen new family can receive a checked answer for ${name}`, (t) => {
    const answer = answerNamed(name);
    const cwd = fixture(t, answer);
    const queue = join(cwd, 'data/harvest/queue.jsonl');
    const discovery = records<Queued>(join(ROOT, 'data/harvest/queue.jsonl')).find(
      (row) => row.fingerprint === answer.fingerprint,
    )!;
    writeRecords(queue, [{ ...discovery, status: FamilyStatus.NEW }, promotedRow]);
    const frozen = readFileSync(queue, 'utf8');

    const { outcomes, upstream, registry } = JSON.parse(expectOk(refreshNumbers(cwd)).stdout);
    assert.equal(outcomes[FamilyStatus.NEW], 0);
    assert.equal(outcomes[status], count);
    assert.equal(upstream.answers, applied.upstream);
    assert.equal(registry.answers, applied.registry);
    assert.equal(registry.promotions, 1);

    const search = expectOk(runTool(cwd, ['cli/cli.mts', 'find', '--json', name]));
    const [hit] = JSON.parse(search.stdout).results;
    assert.equal(hit.kind, kind);
    assert.equal(hit.checked, true);
    assert.ok(hit.examples[0].endsWith(proof));

    assert.equal(readFileSync(queue, 'utf8'), frozen);
  });
}

test('a harvest logs the summary outcomes for a promotion of a frozen new family', (t) => {
  const cwd = fixture(t);
  copyRecords(ROOT, cwd);
  const queue = join(cwd, 'data/harvest/queue.jsonl');
  const rows = records<Queued>(queue);
  const [first] = readPromoted();
  rows.find((row) => row.fingerprint === first.fingerprint)!.status = FamilyStatus.NEW;
  writeRecords(queue, rows);

  mockFetch(cwd, `return url.includes("search/") ? ${emptySearch} : ${oldRepository};`);

  const harvested = expectOk(collect(cwd));
  const summary = expectOk(refreshNumbers(cwd));

  for (const [status, count] of Object.entries(JSON.parse(summary.stdout).outcomes)) {
    assert.match(harvested.stdout, new RegExp(`^${status} ${count}$`, 'm'));
  }
});

test('a seed needs its own directory and cannot be mixed with discovery', (t) => {
  const cwd = fixture(t);
  mockFetch(cwd, `console.log("fetch", url); return ${emptySearch};`);
  for (const args of [
    ['--seed', ''],
    ['--seed', cwd, '--retry', 'a/b'],
    ['--seed', cwd, '--seed', cwd],
  ]) {
    const refused = collect(cwd, args);
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /--seed requires one directory and no other mode/);
    assert.doesNotMatch(refused.stdout, /fetch/);
  }
});

test('a truncated reviewed baseline key stops a harvest before discovery', (t) => {
  const cwd = fixture(t);
  const path = join(cwd, 'data/harvest/baseline.json');
  const keys = readJson<string[]>(path);
  keys[14] = keys[14].slice(0, -1);
  writeFileSync(path, JSON.stringify(keys));
  mockFetch(cwd, `console.log("fetch", url);\nreturn ${emptySearch};`);

  for (const args of [[], ['--discard-invalid-checkpoint']]) {
    const refused = collect(cwd, args);
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /ZodError/);
    assert.doesNotMatch(refused.stdout, /fetch/);
    assert.deepEqual(readdirSync(join(cwd, '.cache')), []);
  }
});

test('failed HEAD bodies and fixed-list lookups are isolated, search errors are fatal', (t) => {
  const cwd = fixture(t);
  const cache = join(cwd, '.cache/harvest.json');
  const state = initial();
  state.pending = [{ repo: 'a/gone', pushed: '2026-12-19T00:00:00Z' }];
  state.seen['a/gone'] = {
    ...EMPTY_SCAN,
    commit: 'a'.repeat(40),
    pushed: '2026-12-18T00:00:00Z',
  };
  writeFileSync(cache, JSON.stringify(state));

  mockFetch(
    cwd,
    `
    if (url.includes("search/") && !process.env.DENY) return ${emptySearch};
    if (url.includes("ari92p/")) return new Response(null, { status: 403 });
    if (url.includes("/commits/HEAD") || url.includes("bruce3401/"))
      return new Response(new ReadableStream({start(c) { c.error(new TypeError("terminated")); }}));
    return url.includes("repos/") ? ${oldRepository} : ${notFound};
  `,
  );

  const readResult = () => readJson<HarvestResult>(join(cwd, '.cache/harvest-result.json'));

  const isolated = expectOk(collect(cwd));
  assert.match(isolated.stderr, /Skipped repository read: a\/gone/);
  assert.equal(readResult().pending, 1);
  assert.equal(readResult().missed, 2);

  const fatal = collect(cwd, [], { DENY: 'yes' });
  assert.notEqual(fatal.status, 0);
  assert.match(fatal.stderr, /GitHub HTTP 404/);
});

test('an unreadable checkpoint stops a run unless the run may start afresh', (t) => {
  const cwd = fixture(t);
  const cache = join(cwd, '.cache/harvest.json');
  const files = ['harvest/queue.jsonl', 'harvest/witnesses.json', 'harvest/summary.json'];
  const before = readData(cwd, files);
  mockFetch(cwd, `return url.includes("search/") ? ${emptySearch} : ${oldRepository};`);

  const future = { ...initial(), since: '2999-01-01T00:00:00Z' };
  for (const stale of ['{', JSON.stringify(future), JSON.stringify({ ...initial(), seen: 1 })]) {
    writeFileSync(cache, stale);
    const refused = collect(cwd);
    assert.notEqual(refused.status, 0);
    assert.equal(readFileSync(cache, 'utf8'), stale);

    const fresh = expectOk(collect(cwd, ['--discard-invalid-checkpoint']));
    assert.match(fresh.stderr, /Starting afresh/);
    assert.deepEqual(validateState(readJson(cache)).pending, []);
    const result = readJson<HarvestResult>(join(cwd, '.cache/harvest-result.json'));
    assert.equal(result.missed, 0);
    assert.equal(result.baselineFingerprints, readBaseline().length);
    assert.deepEqual(readData(cwd, files), before);
  }
});

/** Commits the present records, as far as a review can tell. */
function prepareReviewBase(cwd: string) {
  mkdirSync(join(cwd, 'base/data'), { recursive: true });
  copyRecords(cwd, join(cwd, 'base'));
  // biome-ignore lint/suspicious/noTemplateCurlyInString: this is a shell expansion.
  const show = 'if [ "$1" = show ]; then cat "base/${2#HEAD:}"; else exec /usr/bin/git "$@"; fi\n';
  writeGit(cwd, show);
}

function renderSummary(cwd: string) {
  const env = { REVIEW_URL: 'https://example.org/evidence' };
  return runTool(cwd, ['scripts/harvest/harvest-summary.mts'], env);
}

function renderRevival(cwd: string, sources: Queued['source'][]) {
  const evidence = queueWitnesses(lettersAnswer)[0];
  const returning = sources.map((source) => ({
    fingerprint: evidence.fingerprint,
    source,
    proofSha256: evidence.proof,
    normalizedLength: 69,
  }));
  writeJson(join(cwd, '.cache/harvest-review.json'), returning);
  return renderSummary(cwd);
}

test('revival requires every returning location to belong to the proposed family', (t) => {
  const cwd = fixture(t, lettersAnswer);
  const other: Queued = {
    fingerprint: 'b65e98a0f7eebcba59be1b6ae18b6037850061a12376987c15cac781d98a1498',
    source: {
      repo: 'punnerud/rattle-macos',
      path: 'rattle/tools/arm64-port/M7-symbols/Symbols.antt',
      commit: 'bbf5471177013b4b6d11187172279194828a420e',
      line: 112,
      licence: Licence.APACHE,
    },
    witnesses: [otherOwner],
    proofs: ['a'.repeat(64), 'b'.repeat(64)],
    owners: 2,
    statement: null,
    status: FamilyStatus.LINK_ONLY,
  };
  writeRecords(join(cwd, 'data/harvest/queue.jsonl'), [lettersAnswer, other]);
  prepareReviewBase(cwd);
  writeJson(join(cwd, 'base/data/harvest/retirements.json'), [retirement(lettersAnswer)]);
  const { source } = lettersAnswer;
  const extra = { ...source, repo: 'new/repo' };

  expectOk(renderRevival(cwd, [source]));
  expectOk(renderRevival(cwd, [lettersAnswer.witnesses[0]]));
  expectOk(renderRevival(cwd, [{ ...source, commit: '9'.repeat(40), line: 1 }]));

  for (const invalid of [other.source, extra, { ...source, line: source.line + 1 }]) {
    assert.notEqual(renderRevival(cwd, [invalid]).status, 0);
    assert.notEqual(renderRevival(cwd, [source, invalid]).status, 0);
  }

  const recorded = { ...queueWitnesses(lettersAnswer)[0], source: extra };
  writeFileSync(join(cwd, 'data/harvest/witnesses.json'), JSON.stringify([recorded]));
  expectOk(renderRevival(cwd, [extra]));
});

test('review requires real additions and refuses a changed committed field', (t) => {
  const cwd = fixture(t);
  prepareReviewBase(cwd);
  const queue = join(cwd, 'data/harvest/queue.jsonl');
  const committedRetirements = join(cwd, 'base/data/harvest/retirements.json');
  const retirements = join(cwd, 'data/harvest/retirements.json');
  const witnesses = join(cwd, 'data/harvest/witnesses.json');
  const evidence = join(cwd, '.cache/harvest-review.json');

  const { fingerprint, source, proof } = queueWitnesses(eitherAnswer)[0];
  const returning = { fingerprint, source, proofSha256: proof, normalizedLength: 1 };

  assert.match(renderSummary(cwd).stderr, /Expected only additions/);

  writeJson(committedRetirements, [retirement(eitherAnswer)]);
  assert.match(renderSummary(cwd).stderr, /Missing revival evidence/);

  for (const invalid of [
    { fingerprint },
    { ...returning, proofSha256: 'bad' },
    { ...returning, proofSha256: 'b'.repeat(64) },
    { ...returning, normalizedLength: 0 },
    { ...returning, source: { ...source, path: '../Test.antt' } },
  ]) {
    writeJson(evidence, [invalid]);
    assert.notEqual(renderSummary(cwd).status, 0);
  }

  writeJson(evidence, [returning]);
  const revival = expectOk(renderSummary(cwd));
  assert.match(revival.stdout, new RegExp(`Revived family .*${fingerprint}`));

  writeJson(committedRetirements, []);
  writeJson(retirements, [retirement(eitherAnswer)]);
  assert.match(renderSummary(cwd).stderr, /Changed retirements/);

  writeJson(retirements, []);
  writeJson(witnesses, [{ fingerprint, proof, source: { ...source, repo: 'new/repo' } }]);
  const addition = expectOk(renderSummary(cwd));
  assert.match(addition.stdout, /Net families added relative to main \| 0/);
  assert.match(addition.stdout, /Additional locations for existing families \| 1/);
  assert.match(addition.stdout, /normalized lengths\]\(https:\/\/example.org\/evidence\)/);

  const rows = records<Queued>(queue);
  writeFileSync(queue, readFileSync(queue, 'utf8').replace('{', '{ '));
  assert.match(renderSummary(cwd).stderr, /Changed committed rows/);

  rows[0].owners++;
  writeRecords(queue, rows);
  assert.match(renderSummary(cwd).stderr, /Changed committed rows/);
});

const recordFiles = [
  'harvest/queue.jsonl',
  'harvest/witnesses.json',
  'harvest/summary.json',
  'review/answers.jsonl',
  'review/promoted.json',
];

/** A complete scan in which every recorded repository has lost its proofs. */
function emptiedState() {
  const state = initial();
  state.discovered = true;
  const sources = [eitherAnswer.source, ...eitherAnswer.witnesses, promotedRow.source, otherOwner];
  for (const { repo } of sources) {
    record(state, { repo, pushed: state.since }, EMPTY_SCAN);
  }
  return state;
}

function returnedState() {
  const state = emptiedState();
  const { source, statement } = eitherAnswer;
  const candidate = { ...queueWitnesses(eitherAnswer)[0], statement, length: 1 };
  const scan = { ...EMPTY_SCAN, commit: source.commit, files: 1, candidates: [candidate] };
  record(state, { repo: source.repo, pushed: state.since }, scan);
  return state;
}

function findEither(cwd: string) {
  const search = runTool(cwd, ['cli/cli.mts', 'find', '--json', 'tactic.either']);
  return JSON.stringify(JSON.parse(search.stdout).results);
}

test('a promoted family cannot retire, and the refusal writes nothing', (t) => {
  const cwd = fixture(t);
  writeFileSync(join(cwd, '.cache/harvest.json'), JSON.stringify(emptiedState()));
  const before = allFiles(cwd);

  const refused = collect(cwd, ['--review-retire', promotedCard.fingerprint]);

  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /checked declaration.*separate review/i);
  assert.deepEqual(allFiles(cwd), before);
});

test('retirement keeps the evidence and hides the lemma', (t) => {
  const cwd = fixture(t);
  const state = emptiedState();
  const { fingerprint } = eitherAnswer;
  writeFileSync(join(cwd, '.cache/harvest.json'), JSON.stringify(state));
  const before = readData(cwd, recordFiles);

  expectOk(collect(cwd, ['--review-retire', fingerprint]));

  assert.deepEqual(readData(cwd, recordFiles), before);
  const [entry] = readJson<Retirement[]>(join(cwd, 'data/harvest/retirements.json'));
  assert.equal(entry.fingerprint, fingerprint);
  assert.equal(entry.reason, 'no witnesses found in a complete scan');
  assert.match(entry.date, /^\d{4}-\d{2}-\d{2}/);
  assert.equal(entry.scan.through, state.since);
  assert.deepEqual(JSON.parse(runTool(cwd, [NUMBERS]).stdout).retired, [fingerprint]);
  assert.doesNotMatch(findEither(cwd), /tactic.either/);
});

test('a retired family returns only once a read confirms one witness', (t) => {
  const cwd = fixture(t);
  const { fingerprint, source } = eitherAnswer;
  const retirements = join(cwd, 'data/harvest/retirements.json');
  const entry = retirement(eitherAnswer);
  writeJson(retirements, [entry]);
  writeFileSync(join(cwd, '.cache/harvest.json'), JSON.stringify(returnedState()));

  mockFetch(
    cwd,
    `
    if (url.includes("search/")) return ${emptySearch};
    if (url.endsWith("commits/HEAD")) {
      console.log("read HEAD");
      if (process.env.CONFIRM) return new Response("${source.commit}");
    }
    return ${notFound};
  `,
  );

  const before = readData(cwd, recordFiles);
  const retry = ['--retry', source.repo];

  for (const args of [[], retry, retry]) {
    const { stdout } = expectOk(collect(cwd, args));
    assert.match(stdout, /read HEAD/);
    assert.match(stdout, /Harvest partial/);
    assert.deepEqual(readJson(retirements), [entry]);
    assert.deepEqual(readEvidence(cwd), []);
  }

  const quarantined = expectOk(collect(cwd, [], { CONFIRM: 'yes' }));
  assert.doesNotMatch(quarantined.stdout, /read HEAD/);
  assert.deepEqual(readJson(retirements), [entry]);

  const confirmed = expectOk(collect(cwd, retry, { CONFIRM: 'yes' }));
  assert.match(confirmed.stdout, /unchanged: 1/);
  assert.deepEqual(readJson(retirements), []);
  assert.deepEqual(readData(cwd, recordFiles), before);
  assert.match(findEither(cwd), /tactic.either/);
  assert.equal(readEvidence(cwd)[0].fingerprint, fingerprint);
});

test('a live family cannot retire, and the refusal writes nothing', (t) => {
  const cwd = fixture(t);
  writeFileSync(join(cwd, '.cache/harvest.json'), JSON.stringify(returnedState()));
  const before = allFiles(cwd);

  const retire = ['--review-retire', eitherAnswer.fingerprint];
  for (const args of [retire, [...retire, '--extraction-change', 'Changed rule']]) {
    assert.match(collect(cwd, args).stderr, /still present/);
  }

  assert.deepEqual(allFiles(cwd), before);
});

test('a harvest revives an offline proof once and ignores a later push with the same proof', (t) => {
  const cwd = fixture(t);
  const { fingerprint, source } = eitherAnswer;
  const repo = 'returning/proof';
  const queue = readFileSync(join(cwd, 'data/harvest/queue.jsonl'));
  const retirements = join(cwd, 'data/harvest/retirements.json');
  const witnesses = join(cwd, 'data/harvest/witnesses.json');

  writeJson(retirements, [retirement(eitherAnswer)]);
  writeFileSync(join(cwd, 'proof.antt'), scratchModule(answerCard(eitherAnswer, new Map())));
  writeFileSync(join(cwd, 'revision'), source.commit);
  mkdirSync(join(cwd, 'clones/returning__proof'), { recursive: true });
  writeJson(join(cwd, 'sample.json'), [{ repo, pushed: initial().since, rev: source.commit }]);

  mockFetch(
    cwd,
    `
    const pushed_at = process.env.PUSHED ?? "2026-12-20T00:00:00Z";
    const item = { full_name: "${repo}", private: false, pushed_at };
    if (url.includes("search/"))
      return Response.json({ items: [item], total_count: 1, incomplete_results: false });
    return url.includes("/commits/HEAD") ? new Response("c".repeat(40)) : ${notFound};
  `,
  );

  // Supply one blob to the real tree scanner without cloning a remote repository.
  writeGit(
    cwd,
    `case "$1 $2" in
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
  );

  const env = {
    RATTLE_UPSTREAM: cwd,
    https_proxy: 'lower',
    HTTPS_PROXY: 'upper',
    no_proxy: 'local',
    NO_PROXY: 'internal',
  };

  expectOk(collect(cwd, ['--seed', cwd], env));
  const { seen } = readJson<State>(join(cwd, '.cache/harvest.json'));
  assert.equal(seen[repo].candidates.length, 1);
  assert.equal(readJson<Retirement[]>(retirements).length, 1);

  // A failed evidence write must leave the family eligible for a retry.
  const evidence = join(cwd, '.cache/harvest-review.json');
  if (existsSync(evidence)) {
    unlinkSync(evidence);
  }
  mkdirSync(evidence);
  assert.notEqual(collect(cwd, [], env).status, 0);
  assert.equal(readJson<Retirement[]>(retirements).length, 1);
  rmdirSync(evidence);

  expectOk(collect(cwd, [], env));
  assert.equal(readFileSync(join(cwd, 'clone-env'), 'utf8'), 'lower upper local internal \n');
  assert.deepEqual(readJson(retirements), []);

  const [returning, ...others] = readEvidence(cwd);
  assert.equal(returning.fingerprint, fingerprint);
  assert.equal(returning.source.repo, repo);
  assert.deepEqual(others, []);

  const saved = readJson<Witness[]>(witnesses);
  assert.equal(saved.length, 1);

  // The write to main was skipped. The data files are as main has them, the checkpoint is not.
  writeJson(retirements, [retirement(eitherAnswer)]);
  writeJson(witnesses, []);
  expectOk(collect(cwd, [], env));
  assert.deepEqual(readJson(retirements), []);
  assert.deepEqual(readJson(witnesses), saved);
  assert.equal(readEvidence(cwd)[0].source.repo, repo);

  writeFileSync(join(cwd, 'revision'), '9'.repeat(40));
  const again = expectOk(collect(cwd, [], { ...env, PUSHED: stamp(Date.now()) }));
  assert.match(again.stdout, /cloned: 1/);
  assert.deepEqual(readJson(witnesses), saved);
  assert.deepEqual(readEvidence(cwd), []);
  assert.deepEqual(readFileSync(join(cwd, 'data/harvest/queue.jsonl')), queue);
});

test('a multi-batch review keeps each witness once when the third owner becomes the selected source', (t) => {
  const cwd = fixture(t);
  copyRecords(ROOT, cwd);
  const queue = join(cwd, 'data/harvest/queue.jsonl');
  const extras = join(cwd, 'data/harvest/witnesses.json');
  const committed = records<Queued>(queue);
  const unrelated = {
    ...queueWitnesses(eitherAnswer)[0],
    source: { ...eitherAnswer.source, repo: 'extra/repo' },
  };
  writeJson(extras, [unrelated]);
  prepareReviewBase(cwd);

  const state = initial();
  state.discovered = true;

  const fingerprint = 'f'.repeat(64);
  const owners = ['a', 'b', 'c'].map((owner, index) => ({
    fingerprint,
    proof: owner.repeat(64),
    length: 3 - index,
    statement: 'permitted'.repeat(128),
    source: {
      repo: `${owner}/repo`,
      commit: owner.repeat(40),
      path: 'Test.antt',
      line: 1,
      licence: Licence.MIT,
    },
  }));

  saveBatch(cwd, state, owners.slice(0, 2));
  assert.equal(saveBatch(cwd, state, owners).witnesses.length, 2);
  expectReviewable(cwd);
  const first = updateLastRow(cwd, committed);
  assert.deepEqual(first.map(witnessKey).sort(), owners.map(witnessKey).sort());
  assert.deepEqual(readJson(extras), [unrelated]);
  assert.deepEqual(saveBatch(cwd, state, owners).evidence, []);

  const latest = owners.map((owner) => ({
    ...owner,
    source: { ...owner.source, commit: `1${owner.source.commit.slice(1)}`, line: 5 },
  }));
  latest[2].proof = 'd'.repeat(64);
  saveBatch(cwd, state, latest);

  latest[2].source = { ...latest[2].source, commit: '2'.repeat(40), line: 8 };
  assert.deepEqual(saveBatch(cwd, state, latest).evidence, []);

  const second = updateLastRow(cwd, committed);
  assert.deepEqual(second.map(witnessKey).sort(), latest.map(witnessKey).sort());
  const saved = readJson<Witness[]>(extras);
  assert.deepEqual(saved.map(witnessKey), [unrelated, owners[2]].map(witnessKey));
  assert.deepEqual(saveBatch(cwd, state, latest).evidence, []);

  // Let the displaced proof reach the extras file, then fail the larger queue write.
  latest[1].proof = 'e'.repeat(64);
  latest[1].source = { ...latest[1].source, commit: '3'.repeat(40) };
  saveBatch(cwd, state, latest);

  const before = readFileSync(queue);
  const interrupted = updateWithFullDisk(cwd, fingerprint);
  assert.equal(interrupted.status, 1, interrupted.stderr);
  assert.match(interrupted.stderr, /EFBIG/);
  assert.deepEqual(readFileSync(queue), before);
  const displaced = second.find((witness) => witness.source.repo === 'b/repo')!;
  assert.deepEqual(readJson(extras), [...saved, displaced]);

  const third = updateLastRow(cwd, committed);
  assert.deepEqual(third.map(witnessKey).sort(), latest.map(witnessKey).sort());
  assert.deepEqual(readJson(extras), [...saved, displaced]);
  assert.deepEqual(saveBatch(cwd, state, latest).evidence, []);

  // The same digest at another line is not an exact replay.
  writeFileSync(queue, before);
  writeJson(extras, [...saved, { ...displaced, source: { ...displaced.source, line: 9 } }]);
  assert.match(collect(cwd, ['--review-update', fingerprint]).stderr, /Duplicate harvest witness/);
});

/** Does what a harvest does with a scan, without reading any repository. */
function saveBatch(cwd: string, state: State, candidates: Candidate[]) {
  const queue = join(cwd, 'data/harvest/queue.jsonl');
  const extras = join(cwd, 'data/harvest/witnesses.json');
  for (const candidate of candidates) {
    const { repo, commit } = candidate.source;
    const scan = { commit, files: 1, skipped: [], candidates: [candidate] };
    record(state, { repo, pushed: state.since }, scan);
  }

  const proposal = propose(
    { queue: records(queue), savedWitnesses: readJson(extras) },
    { repeated: group(candidates, []), candidates },
  );
  writeRecords(queue, proposal.rows);
  writeJson(extras, proposal.witnesses);
  writeJson(join(cwd, '.cache/harvest.json'), state);
  return proposal;
}

function expectReviewable(cwd: string) {
  expectOk(refreshNumbers(cwd));
  expectOk(renderSummary(cwd));
}

function updateLastRow(cwd: string, committed: Queued[]) {
  const queue = join(cwd, 'data/harvest/queue.jsonl');
  const { fingerprint } = records<Queued>(queue).at(-1)!;
  expectOk(collect(cwd, ['--review-update', fingerprint]));
  expectReviewable(cwd);

  const rows = records<Queued>(queue);
  const updated = rows.pop()!;
  assert.deepEqual(rows, committed);
  assert.equal(updated.source.repo, 'c/repo');
  return queueWitnesses(updated);
}

function updateWithFullDisk(cwd: string, fingerprint: string) {
  // Allow the Git snapshot to fit. The appended row spans more than one extra KiB.
  const limit = Math.ceil(statSync(join(cwd, 'base/data/harvest/queue.jsonl')).size / 1024);
  const limited = `trap "" XFSZ; ulimit -f ${limit}; exec "$@"`;
  const update = ['--import', 'tsx', COLLECT, '--review-update', fingerprint];
  return spawnSync('bash', ['-ec', limited, 'bash', process.execPath, ...update], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, RATTLE_UPSTREAM: ROOT, PATH: `${cwd}:/usr/bin` },
  });
}

test('a complete local review can update a withheld row only before its first commit', (t) => {
  const cwd = fixture(t);
  const queue = join(cwd, 'data/harvest/queue.jsonl');
  writeGit(
    cwd,
    `case "$1 $2" in
  "show HEAD:data/harvest/queue.jsonl") cat original ;;
  "show HEAD:data/harvest/witnesses.json") echo "[]" ;;
  *) exec /usr/bin/git "$@" ;;
esac
`,
  );
  writeRecords(join(cwd, 'original'), []);
  const fingerprint = 'f'.repeat(64);
  const candidates = ['a', 'b'].map((owner, index) => ({
    fingerprint,
    length: index + 1,
    proof: String(index).repeat(64),
    statement: 'permitted',
    source: {
      repo: `${owner}/repo`,
      commit: owner.repeat(40),
      line: 1,
      path: 'Test.antt',
      licence: Licence.MIT,
    },
  }));
  const withheld = {
    fingerprint,
    source: { ...candidates[0].source, licence: null },
    status: FamilyStatus.LINK_ONLY,
    statement: null,
    owners: 2,
    witnesses: [candidates[1].source],
    proofs: candidates.map((candidate) => candidate.proof),
  };
  writeRecords(queue, [withheld]);
  writeRecords(join(cwd, 'data/harvest/queue-proofs.jsonl'), []);
  const state = initial();
  for (const candidate of candidates) {
    const { repo, commit } = candidate.source;
    const scan = { commit, files: 1, skipped: [], candidates: [candidate] };
    record(state, { repo, pushed: state.since }, scan);
  }
  const update = ['--review-update', fingerprint];

  writeFileSync(join(cwd, '.cache/harvest.json'), JSON.stringify(state));
  assert.match(collect(cwd, update).stderr, /complete scan/);

  state.discovered = true;
  writeFileSync(join(cwd, '.cache/harvest.json'), JSON.stringify(state));
  assert.notEqual(collect(cwd, ['--discard-invalid-checkpoint', ...update]).status, 0);
  assert.deepEqual(records<Queued>(queue), [withheld]);

  expectOk(collect(cwd, update));
  assert.equal(records<Queued>(queue)[0].statement, 'permitted');

  cpSync(queue, join(cwd, 'original'));
  assert.match(collect(cwd, update).stderr, /committed queue row/);
});

/** Leaves one queued family with a witness in the given repository. */
function queueOnly(cwd: string, repo: string) {
  const row = {
    ...eitherAnswer,
    witnesses: [otherOwner],
    proofs: ['a'.repeat(64), 'b'.repeat(64)],
    owners: 2,
    source: { ...eitherAnswer.source, repo },
  };
  writeRecords(join(cwd, 'data/harvest/queue.jsonl'), [row]);
  writeRecords(join(cwd, 'data/harvest/queue-proofs.jsonl'), []);
}

test('fixed-list recovery reads a push before the new cursor and retains unresolved witnesses', (t) => {
  const cwd = fixture(t);
  const repo = 'ari92p/rattle-arm64';
  queueOnly(cwd, repo);
  const cache = join(cwd, '.cache/harvest.json');

  const state = initial();
  state.since = '2026-12-19T00:00:00Z';
  const scan = { ...EMPTY_SCAN, commit: 'a'.repeat(40) };
  record(state, { repo, pushed: '2026-12-18T00:00:00Z' }, scan);
  writeFileSync(cache, JSON.stringify(state));

  mockFetch(
    cwd,
    `
    if (url.includes("search/")) return ${emptySearch};
    if (url.endsWith("commits/HEAD")) {
      console.log("read HEAD");
      return new Response("a".repeat(40));
    }
    if (!url.endsWith("${repo}")) return ${notFound};
    if (process.env.FAIL) return new Response(null, { status: Number(process.env.FAIL) });
    return Response.json({ full_name: "${repo}", pushed_at: "2026-12-20T00:00:00Z", private: false });
  `,
  );

  for (const status of ['403', '404']) {
    const failed = expectOk(collect(cwd, [], { FAIL: status }));
    assert.match(failed.stdout, /Harvest partial/);
    const retire = collect(cwd, ['--review-retire', eitherAnswer.fingerprint]);
    assert.match(retire.stderr, /complete scan/);
  }

  const recovered = expectOk(collect(cwd));
  assert.match(recovered.stdout, /read HEAD/);
  assert.match(recovered.stdout, /Harvest complete/);
  assert.equal(readJson<State>(cache).seen[repo].pushed, '2026-12-20T00:00:00Z');
});

test('invalid timestamps never replace a valid checkpoint or seed an unreadable one', (t) => {
  const cwd = fixture(t);
  const cache = join(cwd, '.cache/harvest.json');
  const pushed = '2026-12-18T00:00:00.000Z';
  const repo = 'a/test';
  const rev = readFileSync(join(cwd, 'UPSTREAM'), 'utf8').trim();

  mkdirSync(join(cwd, 'clones'));
  symlinkSync(ROOT, join(cwd, 'clones/a__test'));
  writeJson(join(cwd, 'sample.json'), [{ repo, pushed, rev }]);
  mockFetch(
    cwd,
    `
    const item = { full_name: "${repo}", private: false, pushed_at: "${pushed}" };
    return url.includes("search/") ?
      Response.json({ items: [item], total_count: 1, incomplete_results: false }) : ${notFound};
  `,
  );

  assert.notEqual(collect(cwd, ['--seed', cwd]).status, 0);
  assert.ok(!existsSync(cache));

  const state = initial();
  record(state, { repo, pushed: state.since }, { ...EMPTY_SCAN, commit: rev });
  const before = JSON.stringify(state);
  writeFileSync(cache, before);
  assert.notEqual(collect(cwd).status, 0);
  assert.equal(readFileSync(cache, 'utf8'), before);
});

test('a slow clock blocks future retirement reviews but still loads the snapshot in CLI and MCP', async (t) => {
  const cwd = fixture(t, lettersAnswer);
  const path = join(cwd, 'data/harvest/retirements.json');
  const entry = retirement(lettersAnswer);
  entry.date = '2026-12-22T10:16:28Z';
  entry.scan.through = '2026-12-21T18:25:37Z';
  writeJson(path, [entry]);

  const slowClock = stopClock(cwd, '2026-12-22T10:16:27Z');
  const find = (query: string) =>
    runTool(cwd, [...slowClock, 'cli/cli.mts', 'find', '--json', query]);
  const visible = 'native.List.take-length';
  const hidden = 'tactic.some-letters';

  assert.notEqual(runTool(cwd, [...slowClock, NUMBERS, '--refresh']).status, 0);

  const hits = expectOk(find('length,take'));
  assert.equal(JSON.parse(hits.stdout).results[0].id, visible);
  const miss = find(hidden);
  assert.equal(miss.status, 1, miss.stderr);
  assert.deepEqual(JSON.parse(miss.stdout).results, []);

  const client = await connect(t, cwd, slowClock);
  const refused = await client.callTool({ name: ToolName.SHOW, arguments: { id: hidden } });
  assert.equal(refused.isError, true);
  const shown = await client.callTool({ name: ToolName.SHOW, arguments: { id: visible } });
  assert.ok(!shown.isError);

  writeJson(path, [{ ...entry, date: '2026-12-20T00:00:00Z' }]);
  const contradictory = find('length,take');
  assert.notEqual(contradictory.status, 0, 'consumers still reject a cursor later than retirement');
});

test('MCP hides retired ids and nested applications while keeping their declarations', async (t) => {
  const cwd = fixture(t);
  const application = reviewedAnswers().find((row) => row.answer?.target)!;
  const { target } = application.answer!;
  const retired = [eitherAnswer, application].map(retirement);
  writeJson(join(cwd, 'data/harvest/retirements.json'), retired);
  const client = await connect(t, cwd);

  const hidden = await client.callTool({
    name: ToolName.SHOW,
    arguments: { id: 'tactic.either' },
  });
  assert.equal(hidden.isError, true);

  const declaration = await client.callTool({ name: ToolName.SHOW, arguments: { id: target } });
  assert.ok(!declaration.isError);
  assert.ok(!JSON.stringify(declaration.structuredContent).includes(application.fingerprint));

  const search = await client.callTool({
    name: ToolName.FIND,
    arguments: { query: 'tactic.either' },
  });
  assert.deepEqual(CallToolResultSchema.parse(search).structuredContent?.results, []);
});

const trackedFork = 'wcygan/rattle';
const oldPush = '2026-12-19T00:00:00Z';
const recentPush = '2026-12-20T00:00:00Z';

/** Each search answers with the next push from PUSHES. Direct lookups fail. */
function overlappingSearches(t: TestContext, lookups: string[]) {
  const cwd = fixture(t);
  queueOnly(cwd, trackedFork);
  const state = initial();
  state.since = oldPush;
  state.lookups = lookups;
  const scan = { ...EMPTY_SCAN, commit: 'a'.repeat(40) };
  record(state, { repo: trackedFork, pushed: oldPush }, scan);
  writeFileSync(join(cwd, '.cache/harvest.json'), JSON.stringify(state));

  mockFetch(
    cwd,
    `
    if (!url.includes("search/")) return ${notFound};
    globalThis.pushes ??= JSON.parse(process.env.PUSHES);
    const pushed_at = pushes.shift();
    const full_name = pushed_at === "${oldPush}" ? "${trackedFork.toUpperCase()}" : "${trackedFork}";
    const items = pushed_at ? [{ full_name, private: false, pushed_at }] : [];
    return Response.json({ items, total_count: items.length, incomplete_results: false });
  `,
  );
  return cwd;
}

for (const { order, pushes } of [
  { order: 'newest first', pushes: [recentPush, oldPush] },
  { order: 'oldest first', pushes: [oldPush, recentPush] },
]) {
  test(`overlapping searches retain the latest push, ${order}`, (t) => {
    const cwd = overlappingSearches(t, []);

    const scan = expectOk(collect(cwd, [], { PUSHES: JSON.stringify(pushes) }));

    assert.match(scan.stdout, /Harvest partial/);
    const { pending } = readJson<State>(join(cwd, '.cache/harvest.json'));
    assert.deepEqual(
      pending.map((read) => [read.repo, read.pushed, read.failures]),
      [[trackedFork, recentPush, 1]],
    );
    const retire = collect(cwd, ['--review-retire', eitherAnswer.fingerprint]);
    assert.match(retire.stderr, /complete scan/);
  });
}

test('a search hit cannot clear a failed lookup', (t) => {
  const cwd = overlappingSearches(t, [trackedFork.toUpperCase()]);

  const scan = expectOk(collect(cwd, [], { PUSHES: JSON.stringify([oldPush]) }));

  assert.match(scan.stdout, /Harvest partial/);
  assert.deepEqual(readJson<State>(join(cwd, '.cache/harvest.json')).lookups, [trackedFork]);
  const retire = collect(cwd, ['--review-retire', eitherAnswer.fingerprint]);
  assert.match(retire.stderr, /complete scan/);
});

for (const spelling of ['old/repo', 'OLD/REPO']) {
  test(
    'a failed manual retry for ' +
      spelling +
      ' starts quarantine at the attempt time without advancing discovery',
    (t) => {
      const cwd = fixture(t);
      const repo = 'old/repo';
      const cache = join(cwd, '.cache/harvest.json');
      const since = '2026-12-19T00:00:00Z';
      const now = '2027-01-19T00:00:00Z';

      const state = initial();
      state.since = since;
      state.pending = [{ repo, pushed: since, failures: 2, lastAttempt: since }];
      state.seen[repo] = { ...EMPTY_SCAN, commit: 'a'.repeat(40), pushed: initial().since };
      writeFileSync(cache, JSON.stringify(state));
      mockFetch(cwd, `return url.includes("search/") ? ${emptySearch} : ${notFound};`);
      const later = [...stopClock(cwd, now), '--import', './mock.mjs', COLLECT];

      expectOk(runTool(cwd, [...later, '--retry', spelling]));
      const failed = readJson<State>(cache);
      assert.equal(failed.since, since);
      assert.equal(failed.pending[0].lastAttempt, now);
      assert.equal(failed.pending[0].retryAfter, '2027-02-16T00:00:00Z');

      expectOk(runTool(cwd, later));
      const next = readJson<State>(cache);
      assert.equal(next.since, now);
      assert.ok(!('baseline' in next));
      assert.deepEqual(next.pending, failed.pending);
    },
  );
}

test('retirement at a witness revision requires a recorded extraction change', (t) => {
  const cwd = fixture(t, lettersAnswer);
  const path = join(cwd, 'data/harvest/retirements.json');
  const entry = retirement(lettersAnswer);
  const { heads } = entry.scan;
  const { source, fingerprint } = lettersAnswer;
  const extra = { ...source, repo: 'extra/r', commit: 'e'.repeat(40) };

  expectWitnessRevisionRefused(cwd, entry, source);
  expectWitnessRevisionRefused(cwd, entry, lettersAnswer.witnesses[0]);

  const extraWitness = { fingerprint, source: extra, proof: 'e'.repeat(64) };
  writeJson(join(cwd, 'data/harvest/witnesses.json'), [extraWitness]);
  entry.scan.repositoriesSeen++;
  heads[extra.repo] = null;
  expectWitnessRevisionRefused(cwd, entry, extra);
  expectWitnessRevisionRefused(cwd, entry, { ...extra, commit: source.commit });

  heads[source.repo] = 'f'.repeat(40);
  writeJson(path, [entry]);
  expectOk(refreshNumbers(cwd));

  heads[source.repo] = source.commit;
  writeJson(path, [{ ...entry, extractionChange: '  ' }]);
  assert.notEqual(refreshNumbers(cwd).status, 0);

  writeJson(path, []);
  const state = initial();
  state.discovered = true;
  for (const [repo, commit] of Object.entries(heads)) {
    record(state, { repo, pushed: state.since }, { ...EMPTY_SCAN, commit });
  }
  writeFileSync(join(cwd, '.cache/harvest.json'), JSON.stringify(state));

  const retire = ['--review-retire', fingerprint];
  assert.match(collect(cwd, retire).stderr, /witness revision/);
  assert.notEqual(collect(cwd, [...retire, '--extraction-change', '  ']).status, 0);
  assert.deepEqual(readJson(path), []);

  const note = 'The scanner now excludes generated declarations.';
  expectOk(collect(cwd, [...retire, '--extraction-change', note]));
  assert.equal(readJson<Retirement[]>(path)[0].extractionChange, note);
  expectOk(refreshNumbers(cwd));
});

function expectWitnessRevisionRefused(
  cwd: string,
  entry: Retirement,
  { repo, commit }: Queued['source'],
) {
  const heads = { ...entry.scan.heads, [repo.toLowerCase()]: commit };
  const atWitness = { ...entry, scan: { ...entry.scan, heads } };
  writeJson(join(cwd, 'data/harvest/retirements.json'), [atWitness]);

  const refused = refreshNumbers(cwd);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /witness revision/);
}

test('count refresh rejects incomplete retirements and checks every recorded witness repo', (t) => {
  const cwd = fixture(t);
  const path = join(cwd, 'data/harvest/retirements.json');
  const entry = retirement(eitherAnswer);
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
    writeJson(path, [invalid]);
    assert.notEqual(refreshNumbers(cwd).status, 0);
  }
  writeJson(path, [entry]);
  expectOk(refreshNumbers(cwd));

  const [witness] = queueWitnesses(eitherAnswer);
  const extra = { ...witness, source: { ...witness.source, repo: 'extra/r' } };
  writeJson(join(cwd, 'data/harvest/witnesses.json'), [extra]);
  assert.notEqual(refreshNumbers(cwd).status, 0);

  scan.heads['extra/r'] = null;
  scan.repositoriesSeen++;
  writeJson(path, [entry]);
  expectOk(refreshNumbers(cwd));
});

test('two harvests append new lines once, preserve all earlier bytes and read nothing twice', (t) => {
  const cwd = fixture(t);
  copyRecords(ROOT, cwd);
  const queue = join(cwd, 'data/harvest/queue.jsonl');
  const digests = join(cwd, 'data/harvest/queue-proofs.jsonl');
  // Valid existing JSONL may have whitespace that reserialization would discard.
  writeFileSync(queue, readFileSync(queue, 'utf8').replace('{', '{ '));
  const prefix = readFileSync(queue);
  const proofs = readFileSync(digests);
  const count = records(queue).length;

  twoOwners(cwd);

  const first = expectOk(collect(cwd));
  assert.match(first.stdout, /cloned: 2/);
  const appended = readFileSync(queue);
  assert.match(first.stdout, /Harvest complete additional locations 4/);
  assert.equal(records(queue).length, count + 2);
  assert.deepEqual(appended.subarray(0, prefix.length), prefix);
  assert.deepEqual(readFileSync(digests), proofs);

  const second = expectOk(collect(cwd));
  assert.match(second.stdout, /seen: 0,/);
  assert.match(second.stdout, /cloned: 0,/);
  assert.match(second.stdout, /Harvest complete additional locations 0/);
  assert.deepEqual(readFileSync(queue), appended);
  assert.deepEqual(readFileSync(digests), proofs);
});

test('a skipped write loses nothing, the next run proposes the same families from the checkpoint', (t) => {
  const cwd = fixture(t);
  copyRecords(ROOT, cwd);
  const committed = tempDir(t, 'main-');
  copyRecords(cwd, committed);
  const files = ['harvest/queue.jsonl', 'harvest/witnesses.json', 'harvest/retirements.json'];
  const mainFiles = readData(committed, files);
  twoOwners(cwd);

  const first = expectOk(collect(cwd));
  const proposedMeaning = parseData(cwd, files);
  assert.match(first.stdout, /cloned: 2,/);
  assert.notDeepEqual(readData(cwd, files), mainFiles);
  const evidence = readEvidence(cwd);

  // Main kept its files, because the writer found that main had moved. The checkpoint stays.
  copyRecords(committed, cwd);
  assert.deepEqual(readData(cwd, files), mainFiles);

  const second = expectOk(collect(cwd));
  assert.match(second.stdout, /seen: 0,/);
  assert.match(second.stdout, /cloned: 0,/);
  // The checkpoint stores the fields of a location in the order of its schema, the scan in its own.
  assert.deepEqual(parseData(cwd, files), proposedMeaning);
  assert.deepEqual(readEvidence(cwd), evidence);
});

/** The meaning of data files, which a different order of the keys leaves unchanged. */
function parseData(cwd: string, files: string[]) {
  return readData(cwd, files).map((text, index) => {
    const lines = files[index].endsWith('.jsonl') ? text.split('\n').filter(Boolean) : [text];
    return lines.map((line) => JSON.parse(line));
  });
}

/** Two repositories that prove the same two statements, one with `refl` and one with `grind`. */
function twoOwners(cwd: string) {
  mockFetch(
    cwd,
    `
    const items = ["a/proof", "b/proof"].map(full_name =>
      ({ full_name, private: false, pushed_at: "2026-12-20T00:00:00Z" }));
    return url.includes("search/") ?
      Response.json({ items, total_count: 2, incomplete_results: false }) : ${oldRepository};
  `,
  );

  writeFileSync(join(cwd, 'a.antt'), offsetProofs('refl'));
  writeFileSync(join(cwd, 'b.antt'), offsetProofs('grind'));
  writeGit(
    cwd,
    `case "$1 $2" in
  "-c core.hooksPath=/dev/null")
    case "$8" in */a/proof.git) echo a ;; */b/proof.git) echo b ;; *) exit 1 ;; esac > "$9/owner" ;;
  "for-each-ref "*|"rev-parse --verify") printf '%040d\\n' 0 | tr 0 "$(cat owner)" ;;
  "ls-tree -rlz") printf '100644 blob ${'b'.repeat(40)} 500\\tproof.antt\\0' ;;
  "cat-file blob") cat "$(dirname "$0")/$(cat owner).antt" ;;
  *) exec /usr/bin/git "$@" ;;
esac
`,
  );
}

function offsetProofs(proof: string) {
  const facts = [731, 732].flatMap((offset) => [
    `pub offset${offset} : (n : ℕ) → n + ${offset} ≡ n + ${offset}`,
    `offset${offset} n = ${proof}`,
  ]);
  return [
    '-- SPDX-License-Identifier: MIT',
    'from RattleGenerated.Prelude use ℕ, ◌+◌, ◌≡◌, refl',
    ...facts,
    '',
  ].join('\n');
}
