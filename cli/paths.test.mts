import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';
import { root } from './paths.mts';

test('checkout defaults to this clone and honors the explicit override', () => {
  const resolveCheckout = (override?: string) =>
    execFileSync(
      process.execPath,
      [
        '--import',
        'tsx',
        '--input-type=module',
        '-e',
        "import { checkout } from './cli/paths.mts'; console.log(checkout)",
      ],
      { cwd: root, encoding: 'utf8', env: { ...process.env, RATTLE_UPSTREAM: override } },
    ).trim();
  assert.equal(resolveCheckout(), join(root, '.cache/rattle'));
  assert.equal(resolveCheckout('alternate'), join(root, 'alternate'));
});
