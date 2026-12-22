import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { createShow } from "./guide.mts";
import { readJson, root } from "./paths.mts";
import { createSearch, readIndex } from "./query.mts";

const cards = readIndex();
const show = createShow(cards);
const search = createSearch(cards);

test("family lookups distinguish the declaration from the hand-proved statement", () => {
  const id = "family.167";
  for (const item of [show(id)!, search({ name: id }).results[0]]) {
    assert.equal(item.id, "native.Bits.bit_and-two-pow-sub-one");
    assert.match(item.statement!, /^\(k n :/);
    assert.match(item.evidence!.statement!, /bit_and x 15/);
    assert.match(item.evidence!.application!, /bit_and-two-pow-sub-one 4 x/);
  }
  for (const card of cards) {
    if (!("witness" in card)) continue;
    const target = card.library ?? ("declaration" in card && card.declaration);
    if (!target) continue;
    const actual = show(target)!;
    for (const row of [show(card.id)!, search({ name: card.id }).results[0]]) {
      assert.equal(row.id, target);
      assert.deepEqual(row.imports, actual.imports);
      assert.equal(row.statement, actual.statement);
      assert.equal(row.evidence!.id, card.id);
      assert.equal(row.evidence!.statement, card.statement);
      if (card.statement && card.statement !== actual.statement && card.fingerprint !==
          cards.find(c => c.id === target)!.fingerprint) {
        assert.ok(row.evidence?.application || row.evidence?.warning, card.id);
      }
    }
  }
});

test("families retain reviewed links to replacements with different premises", () => {
  assert.equal(show("family.70")!.related, "tactic.eight");
  let links = 0;
  for (const id of Object.keys(readJson<object>(join(root, "data/replacements.json")))) {
    const replacement = show(id)!.instead!;
    const family = cards.find(c => "declaration" in c && c.declaration === id)!;
    const answer = show(family.id)!;
    if (answer.related) {
      assert.equal(answer.instead, undefined);
      links++;
    }
    assert.equal(answer.related ?? answer.instead?.id, replacement.id);
  }
  assert.equal(links, 12);
});
