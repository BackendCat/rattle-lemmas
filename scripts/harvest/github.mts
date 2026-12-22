import timers from 'node:timers/promises';
import { validateRepo } from '../../cli/catalog/retirements.mts';

export class ReadFailure extends Error {}

export interface Push {
  repo: string;
  pushed: string;
}

export function retryTime(headers: Headers, now: number) {
  const wait = headers.get('retry-after');
  const retry = wait && !/^\d+$/.test(wait) ? Date.parse(wait) : now + Number(wait) * 1000;
  const reset =
    headers.get('x-ratelimit-remaining') === '0'
      ? Number(headers.get('x-ratelimit-reset')) * 1000 + 1000
      : 0;
  return Math.max(now, retry || 0, reset);
}

let resume = 0;

// All API reads are serialized, including pages and rate limit retries.
let requests = Promise.resolve();
export function github(path: string, accept = 'application/vnd.github+json') {
  const next = requests.then(() => request(path, accept));
  requests = next.then(
    () => {},
    () => {},
  );
  return next;
}

async function rateLimited(response: Response) {
  if (response.status === 429) return true;
  if (response.status !== 403) return false;
  if (
    response.headers.get('x-ratelimit-remaining') === '0' ||
    response.headers.has('retry-after')
  ) {
    return true;
  }
  // A secondary limit can leave quota available and omit Retry-After.
  // Inspect the message locally. Never include it in an error.
  const body = await response.text().catch(() => '');
  return /\b(?:secondary rate limit|rate limit exceeded|abuse detection mechanism)\b/i.test(body);
}

async function request(path: string, accept: string) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN required');
  for (let attempt = 0; ; attempt++) {
    if (resume > Date.now()) await timers.setTimeout(resume - Date.now());
    const response = await fetch(`https://api.github.com/${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: accept, 'User-Agent': 'rattle-lemmas' },
      redirect: 'error',
      signal: AbortSignal.timeout(60000),
    }).catch(() => undefined);
    let throttled = false;
    if (response) {
      resume = retryTime(response.headers, Date.now());
      if (response.ok) return response;
      throttled = await rateLimited(response);
      if (!response.bodyUsed) await response.body?.cancel();
      if (!throttled && response.status < 500) {
        if (response.status === 403) {
          throw new ReadFailure('GitHub HTTP 403. Check token permissions and repository access.');
        }
        throw new ReadFailure(`GitHub HTTP ${response.status}`);
      }
    }
    if (attempt >= 4) {
      throw new ReadFailure(
        throttled ? 'GitHub rate limit retries exhausted' : 'GitHub retries exhausted',
      );
    }
    resume = Math.max(resume, Date.now() + (throttled ? 60000 : 2000) * 2 ** attempt);
  }
}

interface Repository {
  full_name: string;
  pushed_at: string;
  private: boolean;
}

const queries = [
  'rattle',
  'Rattle AnTT in:readme',
  '"anthropics/rattle" in:readme',
  'topic:rattle',
];
// The landscape also tracks selected forks omitted by default from search.
const extra = [
  'ari92p/rattle-arm64',
  'bruce3401/rattle-arm64',
  'i098/rattle.wasm',
  'irvinebroque/rattle',
  'New1Direction/rattle',
  'openrattleorg/rattle',
  'orbitalronin94/rattle',
  'pmarreck/rattle',
  'punnerud/rattle-macos',
  'Ralpberry-Labs/rattle',
  'rattlelang/rattle',
  'RattleSolana/boros',
  's-0-a-r/rattle-macos',
  'SamG-Coder/rattle',
  'wcygan/rattle',
  'xymoxy/rattle',
  'zwade/antt-vscode',
  'zwade/rattle',
  'LJ-XRPL/challenger',
];

export function stamp(ms: number) {
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}

export const firstPush = '2026-12-17T00:00:00Z';

export async function discover(
  since: string,
  until: string,
  known: Set<string>,
  outstanding: string[],
) {
  const missed: string[] = [];
  const found = new Map<string, Push>();
  function remember({ full_name, pushed_at, private: restricted }: Repository, lookup?: string) {
    if (restricted !== false || !pushed_at) {
      if (lookup) throw new Error('Unavailable repository');
      return;
    }
    if (stamp(Date.parse(pushed_at)) !== pushed_at) throw new Error('Invalid push timestamp');
    // A lookup can succeed after search has advanced past its push.
    if (lookup && (full_name.toLowerCase() !== lookup || pushed_at > until)) {
      throw new Error('Unresolved lookup');
    }
    if (pushed_at < (lookup ? firstPush : since) || pushed_at > until) return;
    const key = validateRepo(full_name).toLowerCase();
    if (key !== 'anthropics/rattle' && pushed_at > (found.get(key)?.pushed ?? '')) {
      found.set(key, { repo: full_name, pushed: pushed_at });
    }
  }
  async function search(query: string, first: number, last: number): Promise<void> {
    const range = `${stamp(first)}..${stamp(last)}`;
    const q = encodeURIComponent(`${query} is:public created:>=2026-12-17 pushed:${range}`);
    for (let page = 1; ; page++) {
      const response = await github(`search/repositories?q=${q}&per_page=100&page=${page}`);
      const result: { items: Repository[]; total_count: number; incomplete_results: boolean } =
        await response.json();
      if (result.incomplete_results || result.total_count > 1000) {
        if (last <= first) throw new Error(`Incomplete GitHub search for ${range}`);
        const mid = Math.floor((first + last) / 2000) * 1000;
        await search(query, first, mid);
        await search(query, mid + 1000, last);
        return;
      }
      for (const item of result.items) remember(item);
      if (page * 100 >= result.total_count) return;
    }
  }
  for (const query of queries) await search(query, Date.parse(since), Date.parse(until));
  const lookups = new Map([...outstanding, ...extra].map((repo) => [repo.toLowerCase(), repo]));
  for (const repo of lookups.values()) {
    const key = repo.toLowerCase();
    // A search hit may be stale. Only a direct lookup resolves a prior miss.
    if (found.has(key) && !outstanding.includes(key)) continue;
    try {
      remember(await (await github(`repos/${repo}`)).json(), key);
    } catch (error) {
      if (!known.has(key) && error instanceof ReadFailure && error.message === 'GitHub HTTP 404') {
        continue;
      }
      console.warn('Skipped repository lookup:', repo);
      missed.push(key);
    }
  }
  return { pushes: [...found.values()], missed };
}
