import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { writeRecords } from '../../cli/catalog/jsonl.mts';
import { ROOT } from '../../cli/paths.mts';
import { expectOk, tempDir } from '../../cli/testing.mts';

const harvest = readFileSync(join(ROOT, '.github/workflows/harvest.yml'), 'utf8');
const writer = harvest.split('\n  write:\n')[1].split('run: |\n').at(-1)!;
const [gate, stage] = harvest
  .split('run: |\n')
  .slice(1, 3)
  .map((step) => step.split('\n      - ')[0]);

/** Runs the writer job with shell functions in place of git and gh. */
function runWriter(t: TestContext, env: NodeJS.ProcessEnv, directory = tempDir(t, 'runner temp-')) {
  mkdirSync(join(directory, 'proposal'));
  return spawnSync(
    '/bin/bash',
    [
      '-eo',
      'pipefail',
      '-c',
      `
    git() {
      echo "git $*" >&2
      case "$*" in
        ls-remote*main) echo "$MAIN" ;;
        ls-remote*) echo "$HEAD_SHA" ;;
        rev-parse*) echo proposal ;;
        *" push "*) PR=$REOPENED; test "$LEASE" = ok ;;
      esac
    }
    cp() { echo "cp $*" >&2; }
    cut() { read -r sha && echo "$sha"; }
    gh() {
      echo "gh $*" >&2
      if [[ "$1" = pr ]]; then echo "url/3"
      elif [[ -n "$created" ]]; then printf '%s\\n' "$AFTER"
      else echo "$PR"
      fi
    }
    ${writer}
  `,
    ],
    {
      encoding: 'utf8',
      env: {
        PATH: '/dev/null',
        GITHUB_SHA: 'base',
        MAIN: 'base',
        GITHUB_REPOSITORY: 'owner/project',
        GITHUB_RUN_ID: '123',
        GITHUB_RUN_ATTEMPT: '1',
        HEAD_SHA: 'proposal',
        LEASE: 'ok',
        RUNNER_TEMP: directory,
        AFTER: 'url/3\tharvest/queue-123-1\tproposal\tmain\tbase',
        ...env,
      },
    },
  );
}

test('the workflow proposes data changes only and keeps no cache or checkpoint', () => {
  assert.match(harvest, /npm run harvest -- --weekly/);
  assert.match(harvest, /git diff --name-only HEAD .*data\/harvest\/retirements.json/);
  assert.match(harvest, /proposal\/data\/harvest\/retirements.json/);
  assert.match(writer, /git add .*data\/harvest\/.*retirements/);
  assert.doesNotMatch(harvest, /checkpoint|actions\/cache|restore\.mts|harvest\.json/i);
  assert.match(harvest, /if: needs.scan.outputs.proposal != ''/);
});

test('an empty data delta makes no proposal', () => {
  const run = spawnSync('/bin/bash', ['-ec', `git() { :; }\n${gate}`], {
    encoding: 'utf8',
    env: { PATH: '/dev/null', GITHUB_OUTPUT: '/dev/stdout' },
  });

  assert.equal(expectOk(run).stdout, '');
});

test('open and reopened proposals remain untouched, including already merged content', (t) => {
  const open = expectOk(runWriter(t, { PR: '2' }));
  assert.doesNotMatch(open.stderr, / push |gh pr create|PATCH/);

  const reopened = expectOk(runWriter(t, { REOPENED: '2' }));
  assert.doesNotMatch(reopened.stderr, /gh pr create|PATCH/);

  for (const env of [{ MAIN: 'other' }, { LEASE: 'rejected' }, { HEAD_SHA: 'moved' }]) {
    const refused = runWriter(t, env);
    assert.notEqual(refused.status, 0);
    assert.doesNotMatch(refused.stderr, /gh pr create|PATCH/);
  }
});

test('the writer leases a new branch and opens a PR only for its checked head', (t) => {
  const directory = tempDir(t, 'runner temp-');

  const create = expectOk(runWriter(t, {}, directory));

  assert.match(create.stderr, /--force-with-lease=refs\/heads\/harvest\/queue-123-1: origin/);
  assert.match(
    create.stderr,
    /gh pr create --base main --head harvest\/queue-123-1 .*--body-file .*runner temp-.*\/proposal\/harvest.md/,
  );
  const body = readFileSync(join(directory, 'proposal/harvest.md'), 'utf8');
  assert.match(body, /proposal.*base/);
});

test('a concurrent reopen or changed PR head or base requires reconciliation after creation', (t) => {
  const checked = 'url/3\tharvest/queue-123-1\tproposal\tmain\tbase';

  for (const listed of [
    '',
    `${checked}\nurl/2`,
    checked.replace('proposal', 'moved'),
    checked.replace('main', 'other'),
    checked.replace('base', 'advanced'),
    checked.replace('url/3', 'url/4'),
  ]) {
    const refused = runWriter(t, { AFTER: listed });
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /gh pr create/);
    assert.match(refused.stdout, /Reconcile/);
    assert.doesNotMatch(refused.stderr, /PATCH|pr close/);
  }
});

test('the scan, artifact and writer carry the same JSONL queue through Bash', (t) => {
  const cwd = tempDir(t, 'runner temp-');
  const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const bash = (script: string) =>
    execFileSync('/bin/bash', ['-eo', 'pipefail', '-c', script], {
      cwd,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, RUNNER_TEMP: cwd, GITHUB_OUTPUT: join(cwd, 'output') },
    });

  const files = ['queue.jsonl', 'retirements.json', 'summary.json', 'witnesses.json'];
  git('init', '--quiet', '--initial-branch=fixture');
  mkdirSync(join(cwd, 'data/harvest'), { recursive: true });
  for (const file of files) {
    writeFileSync(join(cwd, 'data/harvest', file), '');
  }
  git('add', 'data');
  const tree = git('write-tree');

  const queue = join(cwd, 'data/harvest/queue.jsonl');
  writeRecords(queue, [{ fingerprint: 'new' }]);
  const filter = harvest.match(/run: (git diff --exit-code .*)/)![1];

  // Use a local Git tree in place of the runner's checkout commit.
  bash(`npm() { :; }\nnpx() { :; }\n${gate.replace('HEAD', tree)}`);
  assert.equal(readFileSync(join(cwd, 'output'), 'utf8'), 'changed=true\n');
  bash(filter.replace('HEAD', tree));

  bash(`npx() { echo review; }\n${stage}`);
  const proposal = join(cwd, 'proposal/data/harvest');
  assert.deepEqual(readdirSync(proposal).sort(), files);
  const uploads = [...harvest.matchAll(/runner.temp }}\/proposal\/data\/harvest\/(\S+)/g)];
  const uploaded = uploads.map((match) => match[1]);
  assert.deepEqual(uploaded.sort(), files);

  rmSync(join(cwd, 'data'), { recursive: true });
  mkdirSync(join(cwd, 'data/harvest'), { recursive: true });
  bash(writer.match(/^ +cp .*\n +git add .*/m)![0]);
  assert.deepEqual(readFileSync(queue), readFileSync(join(proposal, 'queue.jsonl')));
  assert.equal(git('diff', '--cached', '--name-only', tree), 'data/harvest/queue.jsonl');
});
