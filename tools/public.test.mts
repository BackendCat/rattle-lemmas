import assert from "node:assert/strict";
import test from "node:test";
import { compare, surface } from "./public.mts";

test("an alias starts at the candidate version and spans a full minor series", () => {
  const old = "rattle_lemmas.Powers.pow256", next = "rattle_lemmas.Exponent.exp256";
  const before = surface([]);
  before.lemmas[old] = "type";
  const moved = { ...before, lemmas: { ...before.lemmas, [next]: "type" }, aliases: { [old]: "0.0.0" } };
  assert.throws(() => compare(before, moved, "0.1.2"), /introduced/);
  moved.aliases[old] = "0.1.2";
  compare(before, moved, "0.1.2");
  const retired = { ...before, lemmas: { [next]: "type" } };
  assert.throws(() => compare(moved, retired, "0.2.0"));
  assert.throws(() => compare(moved, { ...moved, aliases: { [old]: "0.1.0" } }, "0.2.0"));
  compare(moved, retired, "0.3.0");
});
