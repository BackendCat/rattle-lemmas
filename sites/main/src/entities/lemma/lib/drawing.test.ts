import assert from "node:assert/strict"
import test from "node:test"

import { drawingOf } from "./drawing"

test("disjunction is a label on either side of a drawing", () => {
  const or = drawingOf("tactic.or-true-left")!
  assert.deepEqual(or.before.map((item) => item.label), ["a"])
  assert.deepEqual(or.after.map((item) => item.label), ["a", "||", "b"])
  const both = drawingOf("std.Bool.or_comm")!
  assert.deepEqual(both.before.map((item) => item.label), ["a", "||", "b"])
  assert.deepEqual(both.after.map((item) => item.label), ["b", "||", "a"])
})
