import assert from "node:assert/strict";
import test from "node:test";
import { createPlanner, searchError } from "./input.mts";
import { createSearch, readIndex } from "./query.mts";
import { argumentsForSearch } from "./search-cli.mts";

const cards = readIndex();
const plan = createPlanner(cards);
const search = createSearch(cards);

function cli(...args: string[]) {
  return argumentsForSearch(args, plan)!;
}

test("every visible id and lemma name is a first hit in both interfaces", () => {
  for (const { id, name } of cards) {
    for (const input of [cli(id), cli("--name", id), plan({ names: [id] }), plan({ name: id })]) {
      assert.equal(searchError(input), undefined, id);
      assert.equal(search(input).cards[0]?.id, id, id);
    }
    for (const input of [cli(name), plan({ names: [name] })]) {
      assert.equal(searchError(input), undefined, name);
      assert.equal(search(input).cards[0]?.name, name, name);
    }
  }
});

test("recognize pasted goals, explicit forms and definitions", () => {
  for (const statement of ["a = b", "a <= b", "x && y", "a + b", "x -> y", "a+b=b+a",
    "(xs : List A) -> length (reverse xs) = length xs"]) {
    const terms = statement.split(" ");
    for (const args of [[statement], terms]) {
      assert.deepEqual(cli(...args), { statement });
      assert.deepEqual(plan({ names: args }), { statement });
    }
  }
  assert.deepEqual(cli("--names", "reverse"), { names: ["reverse"] });
  assert.deepEqual(cli("--statement", "drop_take_swap"), { statement: "drop_take_swap" });
  assert.deepEqual(cli("length"), { names: ["length"] });
  assert.deepEqual(cli("length,take"), { names: ["length", "take"] });
  assert.deepEqual(cli("drop", "take"), { names: ["drop", "take"] });
  assert.deepEqual(cli("std.List.append_assoc"), { name: "std.List.append_assoc" });
  assert.deepEqual(cli("replicate_next"), { name: "replicate_next" });
  const explicit = { statement: "x = y", names: ["std.Path.\u2261", "length"] };
  assert.deepEqual(plan(explicit), explicit);
});

test("empty results suggest a specific next query", () => {
  for (const [text, hint] of [
    ["drop-take-swap", /drop_take_swap/], ["lenght-reverse", /length-reverse/],
    ["drop_take_swp", /drop_take_swap/], ["+", /operator/i],
    ["frobnicate x = quux", /definition/i], ["does frobnicate commute with shuffle", /AnTT/],
  ] as const) {
    const result = search(cli(text));
    assert.deepEqual(result.cards, []);
    assert.match(result.message!, hint);
  }
});

test("hidden and family hits point to their checked registry import", () => {
  for (const card of cards) {
    if (card.home !== "registry") continue;
    const expected = { id: card.id, import: card.import, status: "accepted" };
    for (const name of [card.family, card.copiedFrom]) {
      if (name) assert.deepEqual(search({ name }).cards[0].substitute, expected, name);
    }
  }
  const copy = cards.find(c => c.home === "registry" && c.copiedFrom);
  assert.ok(copy && copy.home === "registry");
  const hidden = cards.find(c => c.id === copy.copiedFrom)!;
  for (const changed of [{ ...copy, checked: {} }, { ...copy, fingerprint: "different" }]) {
    const lookup = createSearch([changed, hidden]);
    assert.equal(lookup({ name: hidden.id }).cards[0].substitute, undefined);
  }
});
