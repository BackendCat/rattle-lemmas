import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import timers from 'node:timers/promises';
import { github } from './github.mts';

/** The request queue shares one resume time across calls. */
let now = 1_800_000_000_000;

function mockGitHub(t: TestContext, responses: Response[]) {
  const previous = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = 'secret-token';
  t.after(() => {
    if (previous === undefined) {
      delete process.env.GITHUB_TOKEN;
    } else {
      process.env.GITHUB_TOKEN = previous;
    }
  });

  const delays: number[] = [];
  t.mock.method(Date, 'now', () => now);
  t.mock.method(timers, 'setTimeout', async (ms: number) => {
    delays.push(ms);
    now += ms;
  });
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    const response = responses.shift();
    assert.ok(response, 'unexpected GitHub request');
    return response;
  });
  return { fetch, delays };
}

test('a permission denial fails once without exposing credentials or blocking queued reads', async (t) => {
  const denial = Response.json(
    { message: 'Resource not accessible by secret-token' },
    { status: 403, headers: { 'x-ratelimit-remaining': '42' } },
  );
  const ok = new Response('next');
  const { fetch, delays } = mockGitHub(t, [denial, ok]);

  const denied = github('repos/private/path?token=secret-token');
  const next = github('repos/public/other');

  await assert.rejects(denied, {
    message: 'GitHub HTTP 403. Check token permissions and repository access.',
  });
  assert.equal(await next, ok);
  assert.equal(fetch.mock.callCount(), 2);
  assert.deepEqual(delays, []);
});

test('GitHub throttling respects primary resets, Retry-After and secondary backoff', async (t) => {
  const reset = Math.floor(now / 1000) + 90;
  const exhausted = new Response(null, {
    status: 403,
    headers: {
      'x-ratelimit-remaining': '0',
      'x-ratelimit-reset': String(reset),
    },
  });
  const later = new Response(null, { status: 403, headers: { 'retry-after': '150' } });
  const secondary = Response.json(
    { message: 'You have exceeded a secondary rate limit.' },
    { status: 403, headers: { 'x-ratelimit-remaining': '42' } },
  );
  const ok = new Response('success');
  const { fetch, delays } = mockGitHub(t, [
    exhausted,
    later,
    secondary,
    new Response(null, { status: 429 }),
    ok,
  ]);

  const start = Date.now();
  assert.equal(await github('search/repositories'), ok);
  assert.equal(fetch.mock.callCount(), 5);
  assert.deepEqual(delays, [reset * 1000 + 1000 - start, 150000, 240000, 480000]);
});

test('message-only throttling stops after five attempts with a sanitized error', async (t) => {
  const responses = Array.from({ length: 5 }, () =>
    Response.json({ message: 'API rate limit exceeded for secret-token' }, { status: 403 }),
  );
  const { fetch, delays } = mockGitHub(t, responses);

  await assert.rejects(github('repos/private/path'), {
    message: 'GitHub rate limit retries exhausted',
  });
  assert.equal(fetch.mock.callCount(), 5);
  assert.deepEqual(delays, [60000, 120000, 240000, 480000]);
});
