import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('.', import.meta.resolve('#manifest')));
export const upstream = readFileSync(join(root, 'UPSTREAM'), 'utf8').trim();
export const checkout = resolve(process.env.RATTLE_UPSTREAM ?? join(root, '.cache/rattle'));

export const defaultLibrary = 'node_modules/rattle-lemmas';

// npm can hoist the package above a workspace. A temporary npx install
// has no project mount, so show the path after a local installation.
export function installedLibrary() {
  const cwd = process.cwd();
  for (let dir = cwd; ; dir = dirname(dir)) {
    const library = join(dir, defaultLibrary);
    if (statSync(join(library, 'package.json'), { throwIfNoEntry: false })?.isFile()) {
      return relative(cwd, library).replaceAll('\\', '/');
    }
    if (dirname(dir) === dir) return defaultLibrary;
  }
}

export function readJson<T>(path: string): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new Error(`Cannot read ${relative(root, path)}. Reinstall rattle-lemmas.`);
  }
}

export const release = {
  version: readJson<{ version: string }>(join(root, 'package.json')).version,
  rattle: upstream,
};

export function checkoutError(checkout: string) {
  const head = statSync(checkout, { throwIfNoEntry: false })?.isDirectory()
    ? spawnSync('git', ['rev-parse', '--show-toplevel', 'HEAD'], {
        cwd: checkout,
        encoding: 'utf8',
      })
    : undefined;
  if (head?.error) throw head.error;
  const [directory, revision] = head?.stdout.trim().split('\n') ?? [];
  if (head?.status !== 0 || directory !== realpathSync(checkout)) {
    return `${checkout} is not a Rattle checkout.`;
  }
  if (revision !== upstream) {
    return (
      checkout +
      ' is at ' +
      revision.slice(0, 7) +
      '. This version was checked with Rattle ' +
      upstream.slice(0, 7) +
      '. Check out that commit, or copy the module you need (docs/USING.md).'
    );
  }
  const changes = execFileSync(
    'git',
    ['diff', '--name-only', 'HEAD', '--', 'antt', 'rattle/library', 'rattle/logic'],
    { cwd: checkout, encoding: 'utf8' },
  );
  if (changes.trim()) {
    return `Expected a clean Rattle checkout at ${upstream}`;
  }
}

export function verifyCheckout() {
  const error = checkoutError(checkout);
  if (error) throw new Error(error);
}
