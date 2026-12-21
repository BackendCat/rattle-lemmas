import assert from "node:assert/strict";
import test from "node:test";
import { createQuery, readIndex } from "./query.mts";
import { describe } from "./shape.mts";

const cards = readIndex();
const query = createQuery(cards);

test("lookup by name follows re-exports and respects proof visibility", () => {
  const [found] = query({ name: "append_assoc" });
  assert.equal(found.import, "from std.List use append_assoc");
  assert.equal(found.status, "unchecked");
  const [hidden] = query({ name: "Rattle.core.crate.proofs.Numbers.Elementary.Proofs.Lanes.Lists.is_found" });
  assert.equal(hidden.home, "upstream-hidden");
  assert.ok(!("import" in hidden));
});

test("different definitions stay distinct and an exact fingerprint wins", () => {
  const found = query({ name: "length-take" });
  const native = found.find(c => c.import === "from native.List use length-take")!;
  const std = found.find(c => c.import === "from std.List use length-take")!;
  assert.notEqual(native.fingerprint, std.fingerprint);
  assert.equal(query({ statement: std.statement!, names: std.names })[0].id, std.id);
  assert.equal(query({ fingerprint: native.fingerprint })[0].id, native.id);
});

test("parenthesized premises survive binder removal", () => {
  const a = describe("(x y : A) \u2192 (x \u2261 y) \u2192 f x \u2261 f y");
  const b = describe("{i : B} \u2192 (j : B) \u2192 i \u2261 j \u2192 f i \u2261 f j");
  assert.equal(a.pattern, b.pattern);
  assert.notEqual(a.pattern, describe("(x y : A) \u2192 f x \u2261 f y").pattern);
});

test("only real candidates are ranked and results are bounded", () => {
  const found = query({ names: ["take", "length"] });
  assert.equal(found.length, 5);
  assert.ok(found.every(c => !("match" in c)));
  assert.deepEqual(query({ names: ["unmentioned_name"] }), []);
  assert.deepEqual(query({}), []);
  assert.equal(query({ statement: "(bs : List A) \u2192 length (reverse bs) \u2261 length bs" })[0].name, "length-reverse");
});
