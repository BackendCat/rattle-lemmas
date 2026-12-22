import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { isUpstream, Kind } from '../../cli/catalog/card.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { checkout, readJson, root, upstream } from '../../cli/paths.mts';
import { createShow } from '../../cli/show/show.mts';
import { type Head, harvest, stripComments } from '../index/declarations.mts';
import { record } from './results.mts';

// Read the blobs themselves. A worktree line or a symlink blob is not
// necessarily what GitHub will show at the printed link.
function pinnedFiles(paths: Set<string>) {
  const review = readJson<{ upstream: string; files: Record<string, string> }>(
    join(root, 'data/upstream-licences.json'),
  );
  assert.equal(review.upstream, upstream);
  const input = [...paths].map((path) => `${upstream}:${path}\n`).join('');
  const bytes = execFileSync('git', ['cat-file', '--batch'], {
    cwd: checkout,
    input,
    maxBuffer: 64 << 20,
  });
  let offset = 0;
  const files = new Map<string, { heads: Map<number, Head>; lines: string[]; licence: string }>();
  for (const path of paths) {
    const end = bytes.indexOf(10, offset);
    const header = bytes.toString('ascii', offset, end).match(/^[0-9a-f]+ blob (\d+)$/);
    assert.ok(header, path);
    offset = end + 1 + Number(header[1]);
    const raw = bytes.toString('utf8', end + 1, offset++);
    const licence = path.includes('/third_party/')
      ? review.files[path]
      : /^-- SPDX-License-Identifier: (Apache-2\.0)$/m.exec(raw)?.[1];
    assert.ok(licence, `Review licence for ${path}`);
    const heads = new Map(harvest(stripComments(raw)).map((head) => [head.line, head]));
    files.set(path, { heads, lines: raw.split('\n'), licence });
  }
  assert.equal(offset, bytes.length);
  return files;
}

test('source lines point into pinned blobs including third-party ports', () => {
  const cards = readIndex();
  const show = createShow(cards);
  const fin = show('std.Quot.FinMap.update_same')!.sources[0];
  assert.equal(fin.path, 'antt/third_party/cubical/lib/src/Quot/FinMap.antt');
  assert.equal(fin.line, 54);
  assert.equal(fin.licence, 'MIT');
  assert.equal(
    show('std.List.append_inj')!.sources[0].path,
    'antt/third_party/lean4/lib/src/List.antt',
  );
  const directory = realpathSync(checkout);
  const declarations = cards.filter((card) => isUpstream(card));
  const paths = new Map(
    declarations.map((card) => [
      card.path,
      relative(directory, realpathSync(join(directory, card.path))),
    ]),
  );
  const files = pinnedFiles(new Set(paths.values()));
  let passed = 0;
  let helpers = 0;
  for (const card of declarations) {
    const path = paths.get(card.path)!;
    const { heads, lines, licence } = files.get(path)!;
    const item = show(card.id)!;
    const source = item.sources[0];
    assert.deepEqual(
      source,
      { repo: 'anthropics/rattle', commit: upstream, path, line: card.line, licence },
      card.id,
    );
    const head = heads.get(source.line);
    assert.ok(head, card.id);
    assert.equal(head.name, item.name, card.id);
    assert.ok(lines[source.line - 1].split(/[\s:({\u2983]/u).includes(item.name), card.id);
    if (item.kind === Kind.RATTLE_PRIVATE) {
      assert.equal(item.statement, head.statement, card.id);
      helpers++;
    }
    passed++;
  }
  record('helpers', {
    total: declarations.filter((c) => c.kind === Kind.RATTLE_PRIVATE).length,
    passed: helpers,
  });
  record('sources', { total: declarations.length, passed });
  console.log(passed, 'pinned declaration links checked');
});
