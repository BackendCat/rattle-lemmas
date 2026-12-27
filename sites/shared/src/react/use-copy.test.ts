import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { useCopy } from "./use-copy.ts"

test("a rejected copy exposes the current value for manual selection", async () => {
  const text = "from A use first\nfrom B use second"
  let manual = ""
  let copy: () => Promise<void>
  function CatalogCopy() {
    const { handleCopy } = useCopy(text, (value) => {
      manual = value
    })
    copy = handleCopy
    return null
  }
  // This process has no browser or clipboard.
  renderToStaticMarkup(createElement(CatalogCopy))
  await copy!()
  assert.equal(manual, text)
})
