import assert from "node:assert/strict"
import test from "node:test"

import { findCommand } from "./command.ts"
import { QueryMode } from "./protocol.ts"

test("the terminal command quotes the query and names a chosen reading", () => {
  assert.equal(
    findCommand("a -> b", QueryMode.GOAL),
    "npx -y rattle-lemmas find --as goal 'a -> b'"
  )
  assert.equal(
    findCommand("--x", QueryMode.AUTO),
    "npx -y rattle-lemmas find -- --x"
  )
})
