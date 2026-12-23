import assert from "node:assert/strict"
import test from "node:test"

import { readIndex } from "../../../../cli/catalog/read-index.mts"
import { moduleOf } from "./identity.ts"
import { splitStatement } from "./split-statement.ts"
import { isListed } from "./summary.ts"

test("the module of every lemma can be read from its id", () => {
  for (const card of readIndex().filter(isListed)) {
    const module = "module" in card ? card.module : null
    assert.equal(moduleOf(card), module, card.id)
  }
})

test("premises stand apart from the conclusion", () => {
  assert.deepEqual(
    splitStatement("(a b : Bool) \u2192 a \u2261 b \u2192 b \u2261 a"),
    {
      context: [
        { text: "(a b : Bool)", binder: true },
        { text: "a \u2261 b", binder: false },
      ],
      conclusion: "b \u2261 a",
    }
  )
})

test("a statement that cannot be split safely stays whole", () => {
  assert.equal(splitStatement("(a : Bool \u2192 a"), undefined)
  assert.equal(splitStatement("let x = a in x \u2192 b"), undefined)
})
