import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkLibrary } from "./check.mts";
import { createShow } from "./guide.mts";
import { createPlanner } from "./input.mts";
import { checkout, readJson, root } from "./paths.mts";
import { aliases, compare, surface } from "./public.mts";
import { createSearch, readIndex } from "./query.mts";
import { renames } from "./renames.mts";
import { slug, writeSite } from "./site.mts";

test("an old import, implicit argument, hint, ruleset, search and address survive a rename", t => {
  const saved = renames.splice(0);
  t.after(() => renames.splice(0, renames.length, ...saved));
  const dir = mkdtempSync(join(tmpdir(), "rename-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (file: string, text: string) => writeFileSync(join(dir, file), text);
  const card = readIndex("Slice").find(c => c.id === "rattle_lemmas.Slice.drop_take_swap");
  assert.ok(card?.kind === "rattle-lemmas");
  const old = "rattle_lemmas.Former.earlier";
  mkdirSync(join(dir, "src"));
  copyFileSync(join(root, "src/Slice.antt"), join(dir, "src/Slice.antt"));
  const std = join(checkout, "antt/lib");
  const project = { name: "rattle_lemmas", mounts: { std, native: join(std, "native") }, "native-extensions": ["nat"] };
  write("antt-project.json", JSON.stringify(project));
  write("src/Lib.antt", "pub mod Former\npub mod Slice\n");
  write("src/Former.antt", "");
  const before = surface([{ ...card, id: old, name: "earlier" }], dir);
  renames.push({ old, new: card.id, version: "0.2.0" });
  aliases(dir, true);
  const after = surface([card], dir);
  compare(before, after, "0.2.0");
  assert.throws(() => compare(before, { ...after, lemmas: { [old]: "changed" } }, "0.2.0"));
  assert.throws(() => compare(before, { ...after, json: { ...after.json, "show.name": "number" } }, "0.2.0"));
  mkdirSync(join(dir, "consumer/src"), { recursive: true });
  write("consumer/antt-project.json", JSON.stringify({ ...project, name: "Consumer", mounts: { ...project.mounts, rattle_lemmas: dir } }));
  write("consumer/src/Lib.antt", [
    "from rattle_lemmas.Former use earlier", "from Prim.Native.Nat use ℕ, ◌+◌", "from native.List use drop, take",
    "from std.List use List", "from std.Path use ◌≡◌", "ruleset hints = (earlier)",
    ...["earlier a b xs", "grind earlier", "grind hints"].map((proof, i) =>
      "pub p" + i + " : " + card.statement + "\np" + i + " a b xs = " + proof), "",
  ].join("\n"));
  checkLibrary(join(dir, "consumer"));
  const show = createShow([card]);
  const search = createSearch([card]);
  const plan = createPlanner([card]);
  for (const key of [old, "earlier"]) {
    const hit = search(plan(key)).results[0];
    assert.equal(hit.id, card.id);
    assert.equal(hit.renamedFrom, old);
    assert.equal(show(key)?.renamedFrom, old);
    assert.equal(show(key)?.id, card.id);
  }
  writeSite(dir, [card]);
  assert.deepEqual(readJson(join(dir, "redirects.json")), { [slug(old)]: slug(card.id) });
  assert.deepEqual(readJson(join(dir, "api/v1/lemma/" + slug(card.id) + ".json")), show(card.id));
  write("src/Former.antt", "");
  assert.throws(() => surface([card], dir), /Missing alias/);
  renames.pop();
  assert.throws(() => compare(before, surface([card], dir), "0.2.0"), /Removed/);
  const retired = surface([card], dir);
  assert.throws(() => compare(after, retired, "0.2.1"), /Removed/);
  compare(after, retired, "0.3.0");
});
