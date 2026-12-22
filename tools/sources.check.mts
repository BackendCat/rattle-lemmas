import { record } from "./results.mts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import { createShow } from "./guide.mts";
import { harvest, stripComments } from "./harvest.mts";
import { checkout, readJson, root, upstream } from "./paths.mts";
import { readIndex } from "./query.mts";

// Read the blobs themselves. A worktree line or a symlink blob is not
// necessarily what GitHub will show at the printed link.
function pinnedFiles(paths: Set<string>) {
  const review = readJson<{ upstream: string; files: Record<string, string> }>(join(root, "data/upstream-licences.json"));
  assert.equal(review.upstream, upstream);
  const input = [...paths].map(path => upstream + ":" + path + "\n").join("");
  const bytes = execFileSync("git", ["cat-file", "--batch"], { cwd: checkout, input, maxBuffer: 64 << 20 });
  let offset = 0;
  const files = new Map<string, { names: Map<number, string>; licence: string }>();
  for (const path of paths) {
    const end = bytes.indexOf(10, offset);
    const header = bytes.toString("ascii", offset, end).match(/^[0-9a-f]+ blob (\d+)$/);
    assert.ok(header, path);
    offset = end + 1 + Number(header[1]);
    const raw = bytes.toString("utf8", end + 1, offset++);
    const licence = path.includes("/third_party/") ? review.files[path] :
      /^-- SPDX-License-Identifier: (Apache-2\.0)$/m.exec(raw)?.[1];
    assert.ok(licence, "Review licence for " + path);
    const names = new Map(harvest(stripComments(raw)).map(head => [head.line, head.name]));
    files.set(path, { names, licence });
  }
  assert.equal(offset, bytes.length);
  return files;
}

test("source lines point into pinned blobs including third-party ports", () => {
  const cards = readIndex();
  const show = createShow(cards);
  const fin = show("std.Quot.FinMap.update_same")!.sources[0];
  assert.equal(fin.path, "antt/third_party/cubical/lib/src/Quot/FinMap.antt");
  assert.equal(fin.line, 54);
  assert.equal(fin.licence, "MIT");
  assert.equal(show("std.List.append_inj")!.sources[0].path, "antt/third_party/lean4/lib/src/List.antt");
  const directory = realpathSync(checkout);
  const declarations = cards.filter(card => "path" in card);
  const paths = new Map(declarations.map(card => [card.path, relative(directory, realpathSync(join(directory, card.path)))]));
  const files = pinnedFiles(new Set(paths.values()));
  let passed = 0;
  for (const card of declarations) {
    const path = paths.get(card.path)!;
    const { names, licence } = files.get(path)!;
    const source = show(card.id)!.sources[0];
    assert.deepEqual(source, { repo: "anthropics/rattle", commit: upstream, path, line: card.line, licence }, card.id);
    assert.equal(names.get(source.line), card.name, card.id);
    passed++;
  }
  record("sources", { total: declarations.length, passed });
  console.log(passed, "pinned declaration links checked");
});
