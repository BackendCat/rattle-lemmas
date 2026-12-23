/**
 * Checks every source link that `show` prints against the pinned Rattle: the file, the line,
 * the licence and, for a private lemma, the statement. `npm run ci` runs it.
 * @module
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import {
  isUpstream,
  Kind,
  Licence,
  RATTLE_REPOSITORY,
  type Upstream,
} from '../../cli/catalog/card.mts';
import { readIndex } from '../../cli/catalog/read-index.mts';
import { CHECKOUT, ROOT, readJson, UPSTREAM } from '../../cli/paths.mts';
import { createShow, type Guide } from '../../cli/show/show.mts';
import type { Unprintable } from '../index/index-upstream.mts';
import { type Head, readHeads, stripComments } from '../shared/declarations.mts';
import { Check, record } from '../shared/results.mts';

interface PinnedFile {
  path: string;
  heads: Map<number, Head>;
  lines: string[];
  licence: string;
}

/** A declaration in the index with its printed guide and the file that it cites. */
interface Declaration {
  card: Upstream;
  guide: Guide;
  file: PinnedFile;
}

const show = createShow(readIndex());
const declarations = readDeclarations();

test('third-party ports cite the ported file', () => {
  const [cubical] = show('std.Quot.FinMap.update_same')!.sources;
  assert.equal(cubical.path, 'antt/third_party/cubical/lib/src/Quot/FinMap.antt');
  assert.equal(cubical.line, 54);
  assert.equal(cubical.licence, Licence.MIT);

  const [lean] = show('std.List.append_inj')!.sources;
  assert.equal(lean.path, 'antt/third_party/lean4/lib/src/List.antt');
});

test('source lines point to the declaration in the pinned file', () => {
  for (const { card, guide, file } of declarations) {
    const { path, heads, lines, licence } = file;
    const [source] = guide.sources;
    const pinned = { repo: RATTLE_REPOSITORY, commit: UPSTREAM, path, line: card.line, licence };
    assert.deepEqual(source, pinned, card.id);

    assert.equal(heads.get(source.line)?.name, guide.name, card.id);
    const words = lines[source.line - 1].split(/[\s:({⦃]/u);
    assert.ok(words.includes(guide.name), card.id);
  }

  record(Check.SOURCES, { total: declarations.length, passed: declarations.length });
  console.log(declarations.length, 'pinned declaration links checked');
});

test('private statements equal the types in the pinned files', () => {
  const expected = declarations.filter(({ card }) => card.kind === Kind.RATTLE_PRIVATE);
  const shown = declarations.filter(({ guide }) => guide.kind === Kind.RATTLE_PRIVATE);
  for (const { card, guide, file } of shown) {
    assert.equal(guide.statement, file.heads.get(card.line)?.statement, card.id);
  }

  record(Check.HELPERS, { total: expected.length, passed: shown.length });
});

test('a statement that only its section can state is shown as written, with a notice', () => {
  const { asWritten } = readJson<Unprintable>(join(ROOT, 'data/rattle/unprintable.json'));
  const shown = declarations.filter(
    ({ guide }) => guide.kind === Kind.RATTLE && guide.notice !== undefined,
  );
  assert.deepEqual(shown.map(({ card }) => card.id).sort(), asWritten);
  for (const { card, guide, file } of shown) {
    assert.equal(guide.statement, file.heads.get(card.line)?.written, card.id);
    assert.match(guide.notice!, /as written inside its section/);
    assert.equal(guide.imports.length, 1, card.id);
  }

  record(Check.AS_WRITTEN, { total: asWritten.length, passed: shown.length });
});

function readDeclarations(): Declaration[] {
  const cards = readIndex().filter((card) => isUpstream(card));
  const checkout = realpathSync(CHECKOUT);
  const paths = new Map(
    cards.map(({ path }) => [path, relative(checkout, realpathSync(join(checkout, path)))]),
  );
  const files = new Map(
    readPinnedFiles([...new Set(paths.values())]).map((file) => [file.path, file]),
  );

  return cards.map((card) => {
    const file = files.get(paths.get(card.path) ?? '');
    const guide = show(card.id);
    assert.ok(file && guide, card.id);
    return { card, guide, file };
  });
}

/**
 * Read the blobs themselves. A worktree line or a symlink blob is not
 * necessarily what GitHub will show at the printed link.
 */
function readPinnedFiles(paths: string[]): PinnedFile[] {
  const review = readJson<{ upstream: string; files: Record<string, string> }>(
    join(ROOT, 'data/rattle/licences.json'),
  );
  assert.equal(review.upstream, UPSTREAM);
  const bytes = execFileSync('git', ['cat-file', '--batch'], {
    cwd: CHECKOUT,
    input: paths.map((path) => `${UPSTREAM}:${path}\n`).join(''),
    maxBuffer: 64 << 20,
  });

  let offset = 0;
  const files = paths.map((path) => {
    const headerEnd = bytes.indexOf('\n', offset);
    const header = bytes.toString('ascii', offset, headerEnd).match(/^[0-9a-f]+ blob (\d+)$/);
    assert.ok(header, path);
    const start = headerEnd + 1;
    const end = start + Number(header[1]);
    const text = bytes.toString('utf8', start, end);
    offset = end + 1; // Git ends every blob of the batch with a newline.

    const licence = path.includes('/third_party/')
      ? review.files[path]
      : /^-- SPDX-License-Identifier: (Apache-2\.0)$/m.exec(text)?.[1];
    assert.ok(licence, `Review licence for ${path}`);
    const heads = new Map(readHeads(stripComments(text)).map((head) => [head.line, head]));
    return { path, heads, lines: text.split('\n'), licence };
  });
  assert.equal(offset, bytes.length);
  return files;
}
