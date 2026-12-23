import assert from "node:assert/strict"
import { test } from "node:test"

import { answerOf } from "./answer-of"

const paste = "from m use l"

test("a row says where the answer is, also for a lemma with a replacement", () => {
  assert.equal(answerOf({ kind: "rattle", paste }), "in Rattle: one import")
  assert.equal(answerOf({ kind: "tactic", paste }), "one tactic")
  assert.equal(answerOf({ kind: "rattle-lemmas", paste }), "in rattle-lemmas")
  assert.equal(
    answerOf({ kind: "link-only", paste: null }),
    "no ready answer yet"
  )
  for (const [instead, answer] of [
    ["rattle_lemmas.List.a", "in rattle-lemmas"],
    ["tactic.a", "one tactic"],
    ["std.List.a", "in Rattle: one import"],
  ])
    assert.equal(answerOf({ kind: "rattle-private", paste, instead }), answer)
})
