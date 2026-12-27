import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { writeRecords } from '../../cli/catalog/jsonl.mts';
import { ROOT } from '../../cli/paths.mts';
import { expectOk, tempDir } from '../../cli/testing.mts';

const harvest = readFileSync(join(ROOT, '.github/workflows/harvest.yml'), 'utf8');
const [scanJob, rest] = harvest.split('\n  scan:\n')[1].split('\n  write:\n');
const [writeJob, pagesJob] = rest.split('\n  # The site shows');
const writer = writeJob.split('run: |\n').at(-1)!;
const [gate, stage] = scanJob
  .split('run: |\n')
  .slice(1, 3)
  .map((step) => step.split('\n      - ')[0]);

const FILES = ['queue.jsonl', 'retirements.json', 'summary.json', 'witnesses.json'];

/** Runs the writer step with shell functions in place of git and gh. */
function runWriter(t: TestContext, env: NodeJS.ProcessEnv, directory = tempDir(t, 'runner temp-')) {
  mkdirSync(join(directory, 'proposal'), { recursive: true });
  const output = join(directory, 'output');
  writeFileSync(output, '');
  const run = spawnSync(
    '/bin/bash',
    [
      '-eo',
      'pipefail',
      '-c',
      `
    git() {
      echo "git $*" >&2
      case "$*" in
        ls-remote*)
          head=$MAIN
          if [[ -e "$RUNNER_TEMP/pushed" ]]; then head=$MAIN_AFTER; fi
          if [[ $head == error ]]; then return 128; fi
          echo "$head" ;;
        *" push "*) : > "$RUNNER_TEMP/pushed"; test "$PUSH" = ok || return 1 ;;
      esac
    }
    cp() { echo "cp $*" >&2; }
    cut() { read -r sha && echo "$sha"; }
    ${writer}
  `,
    ],
    {
      encoding: 'utf8',
      env: {
        PATH: '/dev/null',
        GITHUB_SHA: 'base',
        MAIN: 'base',
        MAIN_AFTER: 'base',
        PUSH: 'ok',
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: join(directory, 'summary'),
        RUNNER_TEMP: directory,
        ...env,
      },
    },
  );
  return { run, pushed: readFileSync(output, 'utf8') };
}

test('the workflow runs every four hours and opens no pull request', () => {
  assert.match(harvest, /- cron: '23 \*\/4 \* \* \*'/);
  assert.match(harvest, /npm run harvest -- --discard-invalid-checkpoint/);
  assert.doesNotMatch(harvest, /--weekly|gh pr|pull-requests|--force|\+HEAD|harvest-pr/);
  assert.match(harvest, /git diff --name-only HEAD .*data\/harvest\/retirements.json/);
  assert.match(writer, /git add .*data\/harvest\/.*retirements/);
  assert.match(harvest, /if: needs.scan.outputs.proposal != ''/);
});

test('only the small writer can write, and only the pages job may start a workflow', () => {
  assert.match(harvest, /^permissions:\n {2}contents: read\n/m);
  assert.doesNotMatch(scanJob, /permissions:|: write/);
  assert.equal(writeJob.match(/^ {6}\w[\w-]*: (read|write)$/gm)?.join(), '      contents: write');
  assert.equal(pagesJob.match(/^ {6}\w[\w-]*: (read|write)$/gm)?.join(), '      actions: write');
  assert.match(pagesJob, /gh workflow run pages.yml --ref main/);
  assert.match(pagesJob, /needs.write.outputs.pushed == 'true'/);
});

test('the checkpoint travels in a pinned cache with a new key per run and a prefix to restore', () => {
  const restore = scanJob.match(
    /actions\/cache\/restore@([0-9a-f]{40}) # v\d+\n.*\n.*path: (.*)\n.*key: (.*)\n.*restore-keys: \|\n\s+(.*)/,
  );
  const save = scanJob.match(
    /actions\/cache\/save@([0-9a-f]{40}) # v\d+\n.*\n.*path: (.*)\n.*key: (.*)\n/,
  );
  assert.ok(restore && save);

  const [, restorePin, restorePath, key, prefix] = restore;
  assert.equal(restorePin, save[1]);
  assert.equal(restorePath, '.cache/harvest.json');
  assert.equal(save[2], '.cache/harvest.json');
  assert.equal(save[3], key);
  for (const input of ['UPSTREAM', 'scripts/shared/*.mts', 'docs/Apache-2.0.txt', 'LICENSE']) {
    assert.ok(key.includes(input), input);
  }
  assert.match(key, /-\$\{\{ github.run_id }}-\$\{\{ github.run_attempt }}$/);
  assert.equal(key, `${prefix}\${{ github.run_id }}-\${{ github.run_attempt }}`);

  // Saved before the checks, so a proposal that is not written does not repeat the reads.
  assert.ok(scanJob.indexOf('actions/cache/save') < scanJob.indexOf('npm run ci'));
  assert.ok(scanJob.indexOf('actions/cache/restore') < scanJob.indexOf('npm run harvest'));
});

test('an empty data delta makes no proposal', () => {
  const run = spawnSync('/bin/bash', ['-ec', `git() { :; }\n${gate}`], {
    encoding: 'utf8',
    env: { PATH: '/dev/null', GITHUB_OUTPUT: '/dev/stdout', GITHUB_STEP_SUMMARY: '/dev/null' },
  });

  assert.equal(expectOk(run).stdout, '');
});

test('the writer pushes the checked commit to main without force', (t) => {
  const { run, pushed } = runWriter(t, {});

  assert.match(expectOk(run).stderr, /git .*commit -m Update the harvest queue$/m);
  assert.match(run.stderr, /^git .* push origin HEAD:refs\/heads\/main$/m);
  assert.doesNotMatch(run.stderr, /--force|--mirror|--delete| \+/);
  assert.equal(pushed, 'pushed=true\n');
});

test('main moving during the scan ends the writer cleanly and leaves the files to the next run', (t) => {
  const early = runWriter(t, { MAIN: 'other' });
  assert.doesNotMatch(expectOk(early.run).stderr, /cp |commit| push /);
  assert.equal(early.pushed, '');

  // A push that lost the race finds main elsewhere afterwards.
  const raced = runWriter(t, { PUSH: 'rejected', MAIN_AFTER: 'other' });
  assert.match(expectOk(raced.run).stdout, /Main moved during the scan/);
  assert.equal(raced.pushed, '');
});

test('failure to read main is an error even after a refused push', (t) => {
  for (const head of ['error', '']) {
    const early = runWriter(t, { MAIN: head });
    assert.equal(early.run.status, 1);
    assert.doesNotMatch(early.run.stderr, /cp |commit| push /);
    const late = runWriter(t, { PUSH: 'rejected', MAIN_AFTER: head });
    assert.equal(late.run.status, 1);
    assert.match(late.run.stderr, / push /);
    for (const { run, pushed } of [early, late]) {
      assert.match(run.stdout, /Cannot read main/);
      assert.doesNotMatch(run.stdout, /Main moved/);
      assert.equal(pushed, '');
    }
  }
});

test('a push refused while main stands still is an error', (t) => {
  const { run, pushed } = runWriter(t, { PUSH: 'rejected' });

  assert.equal(run.status, 1);
  assert.match(run.stdout, /refused although main has not moved/);
  assert.equal(pushed, '');
});

test('the scan, artifact and writer carry the same JSONL queue through Bash', (t) => {
  const cwd = tempDir(t, 'runner temp-');
  const output = join(tempDir(t, 'output-'), 'output');
  const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const bash = (script: string) =>
    execFileSync('/bin/bash', ['-eo', 'pipefail', '-c', script], {
      cwd,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, RUNNER_TEMP: cwd, GITHUB_OUTPUT: output },
    });

  git('init', '--quiet', '--initial-branch=fixture');
  mkdirSync(join(cwd, 'data/harvest'), { recursive: true });
  for (const file of FILES) {
    writeFileSync(join(cwd, 'data/harvest', file), '');
  }
  git('add', 'data');
  const tree = git('write-tree');

  const queue = join(cwd, 'data/harvest/queue.jsonl');
  writeRecords(queue, [{ fingerprint: 'new' }]);
  const filter = harvest.match(/run: (test -z .*git status .*)/)![1];

  // Use a local Git tree in place of the runner's checkout commit.
  bash(`npm() { :; }\nnpx() { :; }\n${gate.replace('HEAD', tree)}`);
  assert.equal(readFileSync(output, 'utf8'), 'changed=true\n');
  bash(filter);

  // A new file anywhere else is refused, tracked or not.
  writeFileSync(join(cwd, 'stray.txt'), '');
  assert.throws(() => bash(filter));
  rmSync(join(cwd, 'stray.txt'));

  bash(stage);
  const proposal = join(cwd, 'proposal');
  assert.deepEqual(readdirSync(proposal).sort(), FILES);
  const uploads = [...harvest.matchAll(/runner.temp }}\/proposal\/(\S+)/g)];
  assert.deepEqual(uploads.map((match) => match[1]).sort(), FILES);

  rmSync(join(cwd, 'data'), { recursive: true });
  mkdirSync(join(cwd, 'data/harvest'), { recursive: true });
  bash(writer.match(/^ +cp .*\n +git add .*/m)![0]);
  assert.deepEqual(readFileSync(queue), readFileSync(join(proposal, 'queue.jsonl')));
  assert.equal(git('diff', '--cached', '--name-only', tree), 'data/harvest/queue.jsonl');
});
