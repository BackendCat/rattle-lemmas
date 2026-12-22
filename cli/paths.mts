/**
 * Where things are: this package, the Rattle checkout it was made for, and the project
 * that uses it.
 * @module
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The package root, both in a checkout and in an installed package. */
export const ROOT = fileURLToPath(new URL('.', import.meta.resolve('#manifest')));

/** The commit of Rattle that the index and all proofs were checked with. */
export const UPSTREAM = readFileSync(join(ROOT, 'UPSTREAM'), 'utf8').trim();

/** The Rattle checkout that maintenance uses. */
export const CHECKOUT = resolve(process.env.RATTLE_UPSTREAM ?? join(ROOT, '.cache/rattle'));

/** The path of this package in a project that installed it. */
export const DEFAULT_LIBRARY = 'node_modules/rattle-lemmas';

export interface Release {
  readonly version: string;

  /** The commit in `UPSTREAM`. */
  readonly rattle: string;
}

export const RELEASE: Release = {
  version: readJson<Release>(join(ROOT, 'package.json')).version,
  rattle: UPSTREAM,
};

export function readJson<T>(path: string): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new Error(`Cannot read ${relative(ROOT, path)}. Reinstall rattle-lemmas.`);
  }
}

/**
 * The path from the current directory to the installed package. In a workspace npm can place
 * it above the project, and a temporary npx installation is not in any project.
 */
export function installedLibrary(): string {
  const start = process.cwd();
  for (let directory = start; ; directory = dirname(directory)) {
    const library = join(directory, DEFAULT_LIBRARY);
    const manifest = statSync(join(library, 'package.json'), { throwIfNoEntry: false });
    if (manifest?.isFile()) return relative(start, library).replaceAll('\\', '/');
    if (dirname(directory) === directory) return DEFAULT_LIBRARY;
  }
}

/** Says why a directory is not the clean checkout that this version was made for. */
export function checkoutError(directory: string): string | undefined {
  const [top, revision] = readHead(directory);
  if (!top || top !== realpathSync(directory)) return `${directory} is not a Rattle checkout.`;
  if (revision !== UPSTREAM) {
    return (
      `${directory} is at ${shortCommit(revision)}. ` +
      `This version was checked with Rattle ${shortCommit(UPSTREAM)}. ` +
      'Check out that commit, or copy the module you need (docs/USING.md).'
    );
  }

  const changes = execFileSync(
    'git',
    ['diff', '--name-only', 'HEAD', '--', 'antt', 'rattle/library', 'rattle/logic'],
    { cwd: directory, encoding: 'utf8' },
  );
  return changes.trim() ? `Expected a clean Rattle checkout at ${UPSTREAM}` : undefined;
}

/** A commit as Git abbreviates it. */
export function shortCommit(commit: string): string {
  return commit.slice(0, 7);
}

/** The top directory and the commit of a Git checkout, or nothing. */
function readHead(directory: string): string[] {
  if (!statSync(directory, { throwIfNoEntry: false })?.isDirectory()) return [];

  const head = spawnSync('git', ['rev-parse', '--show-toplevel', 'HEAD'], {
    cwd: directory,
    encoding: 'utf8',
  });
  if (head.error) throw head.error;
  return head.status === 0 ? head.stdout.trim().split('\n') : [];
}

export function verifyCheckout() {
  const error = checkoutError(CHECKOUT);
  if (error) throw new Error(error);
}
