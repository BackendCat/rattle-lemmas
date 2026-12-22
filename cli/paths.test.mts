import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';
import { ROOT } from './paths.mts';

test('the checkout is in this clone unless RATTLE_UPSTREAM says otherwise', () => {
  assert.equal(checkoutWith(undefined), join(ROOT, '.cache/rattle'));
  assert.equal(checkoutWith('alternate'), join(ROOT, 'alternate'));
});

/** The path is read once at startup, so each value needs its own process. */
function checkoutWith(override: string | undefined): string {
  const script = "import { CHECKOUT } from './cli/paths.mts'; console.log(CHECKOUT)";
  const args = ['--import', 'tsx', '--input-type=module', '-e', script];
  const env = { ...process.env, RATTLE_UPSTREAM: override };
  return execFileSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', env }).trim();
}
