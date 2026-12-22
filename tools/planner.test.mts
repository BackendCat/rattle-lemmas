import { record } from "./results.mts";
import assert from "node:assert/strict";
import test from "node:test";
import { createPlanner, searchError } from "./input.mts";
import { createSearch, readIndex } from "./query.mts";

const cards = readIndex();
const plan = createPlanner(cards);
const search = createSearch(cards);

test("every visible id and lemma name is a first result", () => {
  let passed = 0;
  for (const { id, name } of cards) {
    for (const text of [id, name]) assert.equal(searchError(text), undefined, text);
    const first = search(plan(id)).results[0];
    assert.equal(first?.evidence?.id ?? first?.id, id, id);
    const hit = name === id ? first : search(plan(name)).results[0];
    assert.equal(hit?.evidence?.id ?? hit?.name, name, name);
    passed++;
  }
  record("planner", { total: cards.length, passed });
});

test("recognize pasted goals, overrides and definitions", () => {
  for (const statement of ["a = b", "a <= b", "x && y", "a + b", "x -> y", "a+b=b+a",
    "(xs : List A) -> length (reverse xs) = length xs"]) {
    assert.deepEqual(plan(statement), { statement });
  }
  assert.equal(search(plan("length (reverse xs)")).results[0].id, "native.List.length-reverse");
  assert.deepEqual(plan("reverse", "uses"), { names: ["reverse"] });
  assert.deepEqual(plan("Sublist l (insert dec a l)", "goal"), { statement: "Sublist l (insert dec a l)" });
  assert.deepEqual(plan("length"), { names: ["length"] });
  assert.deepEqual(plan("length take"), { names: ["length", "take"] });
  assert.deepEqual(plan("std.List.append_assoc"), { name: "std.List.append_assoc" });
  assert.deepEqual(plan("replicate_next"), { name: "replicate_next" });
});

test("empty results suggest a specific next query", () => {
  const lookup = createSearch(cards.map(c => c.kind === "rattle-lemmas" && c.family === "family.51"
    ? { ...c, name: "drop_take_swap" } : c));
  for (const [text, hint] of [
    ["drop-take-swap", /drop_take_swap/], ["lenght-reverse", /length-reverse/],
    ["drop_take_swp", /drop_take_swap/], ["+", /operator/i],
    ["frobnicate x = quux", /definition/i], ["does frobnicate commute with shuffle", /AnTT/],
  ] as const) {
    const result = lookup(plan(text));
    assert.deepEqual(result.results, []);
    assert.match(result.message!, hint);
  }
});

test("hidden and family hits point to their checked registry import", () => {
  for (const card of cards) {
    if (card.kind !== "rattle-lemmas") continue;
    const expected = { id: card.id, imports: card.imports };
    const row = search({ name: card.family }).results[0];
    assert.equal(row.id, card.id);
    assert.deepEqual(row.imports, card.imports);
    if (card.copiedFrom) assert.deepEqual(search({ name: card.copiedFrom }).results[0].instead, expected);
  }
  const copy = cards.find(c => c.kind === "rattle-lemmas" && c.copiedFrom);
  assert.ok(copy && copy.kind === "rattle-lemmas");
  const hidden = cards.find(c => c.id === copy.copiedFrom)!;
  for (const changed of [{ ...copy, checked: false }, { ...copy, fingerprint: "different" }]) {
    const lookup = createSearch([changed, hidden]);
    assert.equal(lookup({ name: hidden.id }).results[0].instead, undefined);
  }
});
