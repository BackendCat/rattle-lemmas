import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { root } from '../paths.mts';

function find(...args: string[]) {
  return spawnSync(process.execPath, ['--import', 'tsx', 'cli/cli.mts', 'find', ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

test('invalid queries have specific diagnostics and exit 2', () => {
  for (const [args, reason] of [
    [[], /Give a goal/],
    [['--limit'], /Unknown option --limit/],
    [['--as', 'bad'], /Choose goal/],
    [['x'.repeat(5210)], /5210 characters long.*4096/],
    [['('.repeat(65)], /64 nested/],
  ] as const) {
    const result = find(...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, reason);
    assert.doesNotMatch(result.stderr, /\bat |ERR_|node:|file:\/\//);
  }
  assert.equal(find('-h').status, 0);
});

test('piped output defaults to text and JSON misses exit 1', () => {
  assert.match(find('length', 'take').stdout, /^Read as definitions/);
  assert.match(find('sorted', 'insert').stdout, /None of these statements contains "sorted"\./);
  const miss = find('--json', 'take-lenth');
  assert.equal(miss.status, 1);
  assert.match(JSON.parse(miss.stdout).message, /take-length, length-take/);
});
