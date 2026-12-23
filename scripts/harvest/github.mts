/**
 * Reads GitHub: finds the repositories pushed to in a time window, and paces every request
 * by the rate limits.
 * @module
 */

import timers from 'node:timers/promises';
import { RATTLE_REPOSITORY } from '../../cli/catalog/card.mts';
import { validateRepo } from '../../cli/catalog/retirements.mts';

export class ReadFailure extends Error {}
class NotFound extends ReadFailure {}

export interface Push {
  repo: string;
  pushed: string;
}

interface Repository {
  full_name: string;
  pushed_at: string;
  private: boolean;
}

interface SearchPage {
  items: Repository[];
  total_count: number;
  incomplete_results: boolean;
}

/** No repository of interest is older than this. */
export const FIRST_PUSH = '2026-12-17T00:00:00Z';

const queries = [
  'rattle',
  'Rattle AnTT in:readme',
  `"${RATTLE_REPOSITORY}" in:readme`,
  'topic:rattle',
];
/** The landscape also tracks selected forks omitted by default from search. */
const trackedForks = [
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

const PAGE_SIZE = 100;
/** GitHub serves no results past this many for one query. */
const SEARCH_LIMIT = 1000;

const MAX_RETRIES = 4;
const REQUEST_TIMEOUT = 60000;
const THROTTLED_BACKOFF = 60000;
const ERROR_BACKOFF = 2000;

export async function discover(
  since: string,
  until: string,
  known: Set<string>,
  outstanding: string[],
) {
  const newest = new Map<string, Push>();
  for (const query of queries) {
    const repositories = await searchRepositories(query, Date.parse(since), Date.parse(until));
    for (const repository of repositories) {
      if (isPublic(repository)) {
        keepNewest(newest, repository, since, until);
      }
    }
  }

  const missed: string[] = [];
  const lookups = new Map([...outstanding, ...trackedForks].map((repo) => [repoKey(repo), repo]));
  for (const [key, repo] of lookups) {
    // A search hit may be stale. Only a direct lookup resolves a prior miss.
    if (newest.has(key) && !outstanding.includes(key)) continue;

    try {
      keepNewest(newest, await lookUp(repo, until), FIRST_PUSH, until);
    } catch (error) {
      if (!known.has(key) && error instanceof NotFound) continue;
      console.warn('Skipped repository lookup:', repo);
      missed.push(key);
    }
  }

  return { pushes: [...newest.values()], missed };
}

/** Repository names are compared without case, as GitHub does. */
export function repoKey(repo: string): string {
  return repo.toLowerCase();
}

export function stamp(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}

async function searchRepositories(
  query: string,
  first: number,
  last: number,
): Promise<Repository[]> {
  const range = `${stamp(first)}..${stamp(last)}`;
  const created = FIRST_PUSH.slice(0, 10);
  const terms = encodeURIComponent(`${query} is:public created:>=${created} pushed:${range}`);

  const found: Repository[] = [];
  for (let page = 1; ; page++) {
    const path = `search/repositories?q=${terms}&per_page=${PAGE_SIZE}&page=${page}`;
    const response = await github(path);
    const { items, total_count, incomplete_results }: SearchPage = await response.json();
    if (incomplete_results || total_count > SEARCH_LIMIT) {
      if (last <= first) throw new Error(`Incomplete GitHub search for ${range}`);
      const middle = Math.floor((first + last) / 2000) * 1000;
      const earlier = await searchRepositories(query, first, middle);
      const later = await searchRepositories(query, middle + 1000, last);
      return [...found, ...earlier, ...later];
    }

    found.push(...items);
    if (page * PAGE_SIZE >= total_count) return found;
  }
}

async function lookUp(repo: string, until: string): Promise<Repository> {
  const response = await github(`repos/${repo}`);
  const repository: Repository = await response.json();
  if (!isPublic(repository)) throw new Error('Unavailable repository');

  // A lookup can succeed after search has advanced past its push.
  if (repoKey(repository.full_name) !== repoKey(repo) || repository.pushed_at > until) {
    throw new Error('Unresolved lookup');
  }
  return repository;
}

function isPublic(repository: Repository) {
  return repository.private === false && Boolean(repository.pushed_at);
}

function keepNewest(
  newest: Map<string, Push>,
  { full_name, pushed_at }: Repository,
  since: string,
  until: string,
) {
  if (stamp(Date.parse(pushed_at)) !== pushed_at) {
    throw new Error('Invalid push timestamp');
  }
  if (pushed_at < since || pushed_at > until) {
    return;
  }

  const key = repoKey(validateRepo(full_name));
  if (key !== RATTLE_REPOSITORY && pushed_at > (newest.get(key)?.pushed ?? '')) {
    newest.set(key, { repo: full_name, pushed: pushed_at });
  }
}

let resumeAt = 0;

/** All API reads are serialized, including pages and rate limit retries. */
let requests = Promise.resolve();
export function github(path: string, accept = 'application/vnd.github+json') {
  const next = requests.then(() => request(path, accept));
  requests = next.then(
    () => {},
    () => {},
  );
  return next;
}

async function request(path: string, accept: string) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN required');

  for (let attempt = 0; ; attempt++) {
    if (resumeAt > Date.now()) {
      await timers.setTimeout(resumeAt - Date.now());
    }
    const response = await fetch(`https://api.github.com/${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: accept, 'User-Agent': 'rattle-lemmas' },
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    }).catch(() => undefined);
    if (response) {
      resumeAt = retryTime(response.headers, Date.now());
    }
    if (response?.ok) return response;

    const throttled = response !== undefined && (await rateLimited(response));
    if (response && !response.bodyUsed) {
      await response.body?.cancel();
    }
    if (response && !throttled && response.status < 500) {
      throw refusal(response.status);
    }

    if (attempt >= MAX_RETRIES) {
      const cause = throttled ? 'GitHub rate limit retries' : 'GitHub retries';
      throw new ReadFailure(`${cause} exhausted`);
    }
    const backoff = throttled ? THROTTLED_BACKOFF : ERROR_BACKOFF;
    resumeAt = Math.max(resumeAt, Date.now() + backoff * 2 ** attempt);
  }
}

export function retryTime(headers: Headers, now: number): number {
  // Retry-After is seconds or an HTTP date. An unreadable date counts as no wait.
  const wait = headers.get('retry-after') ?? '0';
  const retryAt = /^\d+$/.test(wait) ? now + Number(wait) * 1000 : Date.parse(wait);

  const isExhausted = headers.get('x-ratelimit-remaining') === '0';
  const resetAt = isExhausted ? Number(headers.get('x-ratelimit-reset')) * 1000 + 1000 : 0;
  return Math.max(now, retryAt || 0, resetAt);
}

async function rateLimited(response: Response) {
  if (response.status === 429) {
    return true;
  }
  if (response.status !== 403) {
    return false;
  }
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

function refusal(status: number) {
  if (status === 404) return new NotFound('GitHub HTTP 404');

  const hint = status === 403 ? '. Check token permissions and repository access.' : '';
  return new ReadFailure(`GitHub HTTP ${status}${hint}`);
}
