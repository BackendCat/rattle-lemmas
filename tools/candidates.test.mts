import assert from "node:assert/strict";
import test from "node:test";
import { signature } from "./card.ts";
import { extract, group, parseFile } from "./candidates.mts";
import { classify } from "./licence.mts";
import { readIndex } from "./query.mts";

function example(owner: string, licence: string | null, proof: string, variable = "n") {
  const parsed = parseFile(Buffer.from([
    "from Prim.Native.Nat use \u2115",
    "from std.Path use \u25cc\u2261\u25cc",
    "pub fact : (" + variable + " : \u2115) \u2192 " + variable + " \u2261 " + variable,
    "fact " + variable + " = " + proof,
  ].join("\n")));
  assert.ok(typeof parsed !== "string");
  return extract(parsed, { repo: owner + "/r", commit: "a".repeat(40), path: "Test.antt", licence })[0];
}

test("distinct owners, definitions and proof texts matter, binder spelling does not", () => {
  const a = example("a", "MIT", "refl"), b = example("b", "MIT", "grind only", "x");
  assert.equal(a.fingerprint, b.fingerprint);
  assert.notEqual(a.fingerprint, signature(a.statement!).fingerprint);
  assert.deepEqual(group([a, example("A", "MIT", "grind")], []), []);
  assert.deepEqual(group([a, example("b", "MIT", "refl")], []), []);
  assert.deepEqual(group([a, b], []), group([b, a], []));
  assert.equal(group([a, b], [])[0].source.repo, "a/r");
  const cards = readIndex();
  for (const home of ["registry", "upstream", "upstream-hidden"]) {
    const card = cards.find(c => c.home === home)!;
    const rows = [a, b].map(c => ({ ...c, fingerprint: card.fingerprint }));
    assert.equal(group(rows, [card])[0].status, home === "registry" ? home : "upstream");
  }
});

test("only permissive statements survive, even if the shortest proof is restricted", () => {
  const a = example("a", null, "refl"), b = example("b", "GPL-3.0", "grind");
  assert.equal(classify("MIT License Copyright X\nPermission is hereby granted\nSOFTWARE.\nExtra terms"), "custom");
  assert.equal(group([a, b], [])[0].status, "link-only");
  assert.equal(a.statement, null);
  assert.equal(b.statement, null);
  const c = example("c", "Apache-2.0", "grind only");
  assert.deepEqual(group([a, b, c], [])[0].source, c.source);
});

test("skip malformed input and balance delimiters outside comments and byte literals", () => {
  assert.equal(parseFile(Buffer.from([255])), "invalid-utf8");
  assert.equal(parseFile(Buffer.from("f : (")), "unbalanced");
  assert.equal(parseFile(Buffer.from("{- {- comment -}")), "unbalanced");
  const body = "bytes = [ b']', b'\"', b'{' ]";
  const parsed = parseFile(Buffer.from(body + " {- {- ( -} -} -- ]"));
  assert.ok(typeof parsed !== "string");
  assert.equal(parsed.source.trim(), body);
});
