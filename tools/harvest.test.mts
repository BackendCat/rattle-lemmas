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

test("section-local references receive explicit arguments in consumer scope", () => {
  const heads = harvest([
    "mod _ {ℓ} {A : Type ℓ} (dec : (x y : A) → Dec (x ≡ y)) where",
    "  abbrev pub idx_of : A → List A → ℕ",
    "  idx_of a xs = zero",
    "  pub idx_of-le-length : (l : List A) (a : A) → idx_of a l ≤ length l",
    "  idx_of-le-length l a = refl",
    "pub outside : idx_of test a xs ≡ zero",
    "outside = refl",
  ].join("\n"));
  assert.match(heads[0].statement, /→ idx_of dec a l ≤ length l$/);
  assert.equal(heads[1].statement, "idx_of test a xs ≡ zero");
});

test("nested sections apply only the parameters of the defining section", () => {
  const heads = harvest([
    "mod _ (x y : A) where",
    "  pub f : A → A",
    "  f a = a",
    "  mod _ (z : A) where",
    "    pub g : A → A",
    "    g a = a",
    "    pub law : f z ≡ g x",
    "    law = refl",
  ].join("\n"));
  assert.equal(heads[0].statement, "(x y : A) → (z : A) → f x y z ≡ g x y z x");
});

test("the public index prints decision procedures and omits failed section types", async () => {
  const { readIndex } = await import("./query.mts");
  const cards = readIndex("List");
  const card = cards.find(c => c.name === "idx_of-le-length" && c.home === "upstream");
  assert.match(card?.statement ?? "", /idx_of dec a l ≤ length l$/);
  assert.ok(!cards.some(c => "module" in c && c.module === "std.List" && c.name === "sum-append"));
});
