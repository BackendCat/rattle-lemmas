import assert from "node:assert/strict"
import test from "node:test"

import { readIndex } from "../../../../../../cli/catalog/read-index.mts"
import { DRAWINGS } from "./drawings"
import { PICTURES } from "./pictures"
import { PLAIN_WORDS } from "./plain-words"

test("every sentence, drawing and picture belongs to a lemma of the index", () => {
  const known = new Set(readIndex().map(({ id }) => id))
  const written = [
    ...Object.keys(PLAIN_WORDS),
    ...Object.keys(DRAWINGS),
    ...PICTURES.map(({ id }) => id),
  ]
  assert.deepEqual(
    written.filter((id) => !known.has(id)),
    []
  )
})
