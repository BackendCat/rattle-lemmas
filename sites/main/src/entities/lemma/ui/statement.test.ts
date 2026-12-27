import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { Statement } from "./statement"

test("a brief statement keeps the condition on a write", () => {
  const html = renderToStaticMarkup(
    createElement(Statement, {
      statement: "(i : Nat) → i < length xs → P i",
      brief: true,
    })
  )
  assert.match(html, /aria-label="Given"/)
  assert.match(html, /length/)
  assert.doesNotMatch(html, /Nat/)
})
