import assert from "node:assert/strict";
import test from "node:test";
import { harvest, stripComments } from "./harvest.mts";

test("extracts multiline signatures and private helpers with source lines", () => {
  const text = [
    "{- pub fake : x \u2261 y -}",
    "mod _ {A : Type 0} where",
    "  pub equal : (x : A)",
    "    \u2192 x \u2261 x -- by reflexivity",
    "  equal x = helper x",
    "    where",
    "      helper : (y : A) \u2192 y \u2261 y",
    "      helper y = refl",
    "  pub count : A \u2192 Bool",
    "  count _ = true",
  ].join("\n");
  const heads = harvest(stripComments(text));
  assert.deepEqual(heads.map(h => [h.line, h.name, h.exported]), [[3, "equal", true], [7, "helper", false]]);
  assert.equal(heads[0].statement, "{A : Type 0} \u2192 (x : A) \u2192 x \u2261 x");
});
