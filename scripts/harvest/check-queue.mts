/**
 * Checks that the working tree only appends to the committed queue files and extra witnesses,
 * compared with `HEAD` and with the base of the pull request or push.
 *
 * Reads the base from `QUEUE_BASE`, or finds the fork point from the main branch. Writes
 * nothing. Exits with 1 and names the file when a committed row changed, an obsolete file is
 * left or the history is shallow.
 *
 * @example
 * npx tsx scripts/harvest/check-queue.mts
 * @module
 */

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../../cli/paths.mts';
import { addedItems, addedRecords, git, LEGACY_PROOFS, LEGACY_QUEUE } from './append-only.mts';
import { PROOFS_FILE, QUEUE_FILE, readQueue, WITNESSES_FILE } from './review.mts';

/** Every path that an append-only file has had, the present one first. */
const APPEND_ONLY = [
  { count: addedRecords, paths: [QUEUE_FILE, 'data/queue.jsonl', LEGACY_QUEUE] },
  { count: addedRecords, paths: [PROOFS_FILE, 'data/queue-proofs.jsonl', LEGACY_PROOFS] },
  { count: addedItems, paths: [WITNESSES_FILE, 'data/harvest-witnesses.json'] },
];

const remoteMain = 'refs/remotes/origin/main';
const localMain = 'refs/heads/main';

refuseObsoleteFiles();
if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
  throw new Error(
    'Queue checks require full history. Run git fetch --unshallow or use fetch-depth: 0 in Actions.',
  );
}

checkAppended('HEAD');
const base = baseRevision();
if (base) {
  checkAppended(base);
}
readQueue();

function refuseObsoleteFiles() {
  const index = join(ROOT, 'data/index');
  const metadata = ['areas.json', 'counts.json', 'names.json', 'projects.json', 'reexports.json'];
  const indexFiles = existsSync(index) ? readdirSync(index) : [];
  const oldAreas = indexFiles.filter((name) => name.endsWith('.json') && !metadata.includes(name));

  const obsolete = [
    LEGACY_QUEUE,
    LEGACY_PROOFS,
    'data/answers.json',
    'data/families.json',
    ...oldAreas.map((name) => `data/index/${name}`),
  ];
  for (const file of obsolete) {
    if (existsSync(join(ROOT, file))) {
      throw new Error(`Remove obsolete ${file}. See data/README.md for the files in use.`);
    }
  }
}

function checkAppended(revision: string) {
  for (const { count, paths } of APPEND_ONLY) {
    // An absent file has no prefix. An unavailable revision must still fail.
    const tree = git('ls-tree', '--name-only', `${revision}^{commit}`, '--', ...paths).split('\n');
    const committedPath = paths.find((path) => tree.includes(path));
    if (committedPath) {
      count(paths[0], revision, committedPath);
    }
  }
}

/** Actions supplies the PR base or the tip before a push to main (possibly several commits). */
function baseRevision(): string | undefined {
  const supplied = process.env.QUEUE_BASE;
  if (supplied) {
    if (!/^[0-9a-f]{40}$/.test(supplied)) {
      throw new Error('Invalid queue base revision');
    }
    // Actions sends zeros for a branch that did not exist before the push.
    return supplied !== '0'.repeat(40) ? supplied : undefined;
  }

  const [head, parent] = git('rev-list', '--parents', '-1', 'HEAD').trim().split(' ');
  if (!parent) return undefined;

  const refs = git('for-each-ref', '--format=%(refname)', remoteMain, localMain).split('\n');
  const main = refs.includes(remoteMain) ? remoteMain : localMain;
  const ancestor = git('merge-base', 'HEAD', main).trim();
  return ancestor === head ? parent : ancestor;
}
