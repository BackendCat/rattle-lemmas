import assert from 'node:assert/strict';
import test from 'node:test';
import { cli } from '../testing.mts';
import { Command, ExitCode } from './options.mts';

const find = (...args: string[]) => cli(Command.FIND, ...args);

test('invalid queries say what is wrong, without a stack', () => {
  for (const [args, reason] of [
    [[], /Give a goal/],
    [['--limit'], /Unknown option --limit/],
    [['--as', 'bad'], /Choose goal/],
    [['x'.repeat(5210)], /5210 characters long.*4096/],
    [['('.repeat(65)], /64 nested/],
  ] as const) {
    const { status, stdout, stderr } = find(...args);

    assert.equal(status, ExitCode.WRONG_INPUT);
    assert.equal(stdout, '');
    assert.match(stderr, reason);
    assert.doesNotMatch(stderr, /\bat |ERR_|node:|file:\/\//);
  }
});

test('help is not an error', () => {
  assert.equal(find('-h').status, ExitCode.FOUND);
});

test('piped output is text by default', () => {
  assert.match(find('length', 'take').stdout, /^Read as definitions/);
  assert.match(find('sorted', 'insert').stdout, /None of these statements contains "sorted"\./);
});

test('a JSON reply without results has advice and its own exit code', () => {
  const { status, stdout } = find('--json', 'take-lenth');

  assert.equal(status, ExitCode.NOTHING_FOUND);
  assert.match(JSON.parse(stdout).message, /take-length, length-take/);
});
