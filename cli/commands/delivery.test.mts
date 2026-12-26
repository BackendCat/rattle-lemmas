import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { ROOT } from '../paths.mts';
import { cli, tempDir } from '../testing.mts';
import { ExitCode } from './options.mts';

test('a full output device fails the command', { skip: !existsSync('/dev/full') }, () => {
  const run = spawnSync(
    'sh',
    [
      '-c',
      'exec "$1" --import tsx cli/cli.mts find length reverse >/dev/full',
      'sh',
      process.execPath,
    ],
    {
      cwd: ROOT,
      encoding: 'utf8',
    },
  );
  assert.equal(run.status, ExitCode.CANNOT_RUN);
  assert.match(run.stderr, /ENOSPC/);
});

test('a reader that closes the pipe early is no error', () => {
  const script = `"$1" --import tsx cli/cli.mts show --json rattle_lemmas.Slice.drop_take_swap; echo "status $?" >&2`;
  const run = spawnSync('sh', ['-c', `{ ${script}; } | true`, 'sh', process.execPath], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(run.stderr, 'status 0\n');
});

test('the printed checkout stops before git can change an existing directory', (t) => {
  const cwd = tempDir(t, 'existing-');
  mkdirSync(join(cwd, 'rattle'));
  const id = 'rattle_lemmas.Slice.drop_take_swap';
  const command = JSON.parse(cli('show', '--json', id).stdout).steps[1];
  const script = `git() { touch ran-git; return 1; }\n${command}`;
  const run = spawnSync('sh', ['-c', script], { cwd });
  assert.equal(run.status, 1);
  assert.ok(!existsSync(join(cwd, 'ran-git')));
});
