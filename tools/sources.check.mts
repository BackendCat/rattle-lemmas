import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import { createShow } from "./guide.mts";
import { checkout, upstream } from "./paths.mts";
import { readIndex } from "./query.mts";

test("source lines point into pinned blobs including third-party ports", () => {
  const cards = readIndex();
  const show = createShow(cards);
  const fin = show("std.Quot.FinMap.update_same")!.sources[0];
  assert.equal(fin.path, "antt/third_party/cubical/lib/src/Quot/FinMap.antt");
  assert.equal(fin.line, 54);
  assert.equal(fin.licence, "MIT");
  assert.equal(show("std.List.append_inj")!.sources[0].path, "antt/third_party/lean4/lib/src/List.antt");
  const blobs = new Map<string, string[]>();
  let count = 0;
  for (const card of cards) {
    if (!("path" in card)) continue;
    const path = relative(realpathSync(checkout), realpathSync(join(checkout, card.path)));
    const source = show(card.id)!.sources[0];
    assert.equal(source.path, path);
    if (path === card.path) continue;
    count++;
    if (!blobs.has(path)) blobs.set(path, execFileSync("git", ["show", upstream + ":" + path],
      { cwd: checkout, encoding: "utf8", maxBuffer: 8 << 20 }).split("\n"));
    assert.ok(blobs.get(path)![source.line - 1]?.includes(card.name), card.id);
    assert.ok(source.licence, path);
  }
  assert.equal(count, 1783);
});
