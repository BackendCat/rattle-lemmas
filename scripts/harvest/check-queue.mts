import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../../cli/paths.mts';
import { git, recordAdditions } from './append-only.mts';
import { readQueue } from './review.mts';

// Actions supplies the PR base or the tip before a push to main (possibly several commits).
function base() {
  const revision = process.env.QUEUE_BASE;
  if (revision) {
    if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error('Invalid queue base revision');
    return revision === '0'.repeat(40) ? undefined : revision;
  }
  const [head, parent] = git('rev-list', '--parents', '-1', 'HEAD').trim().split(' ');
  if (!parent) return;
  const refs = git(
    'for-each-ref',
    '--format=%(refname)',
    'refs/remotes/origin/main',
    'refs/heads/main',
  )
    .trim()
    .split('\n');
  const main = refs.includes('refs/remotes/origin/main')
    ? 'refs/remotes/origin/main'
    : 'refs/heads/main';
  const ancestor = git('merge-base', 'HEAD', main).trim();
  return ancestor === head ? parent : ancestor;
}

function check(revision: string) {
  // An absent file has no prefix. An unavailable revision must still fail.
  const files = git('ls-tree', '--name-only', `${revision}^{commit}`, '--', 'data/').split('\n');
  for (const old of ['data/queue.json', 'data/queue-proofs.json']) {
    const file = `${old}l`;
    if (files.includes(file)) {
      recordAdditions(file, revision);
    } else if (files.includes(old)) {
      recordAdditions(file, revision, old);
    }
  }
}

const index = join(root, 'data/index');
const metadata = ['areas.json', 'counts.json', 'projects.json', 'reexports.json'];
const oldAreas = existsSync(index)
  ? readdirSync(index).filter((f) => f.endsWith('.json') && !metadata.includes(f))
  : [];
for (const file of [
  'data/queue.json',
  'data/queue-proofs.json',
  'data/answers.json',
  'data/families.json',
  ...oldAreas.map((name) => `data/index/${name}`),
]) {
  if (existsSync(join(root, file))) {
    throw new Error(`Remove obsolete ${file}. Use ${file}l instead.`);
  }
}

if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
  throw new Error(
    'Queue checks require full history. Run git fetch --unshallow or use fetch-depth: 0 in Actions.',
  );
}
check('HEAD');
const baseline = base();
if (baseline) check(baseline);
readQueue();
