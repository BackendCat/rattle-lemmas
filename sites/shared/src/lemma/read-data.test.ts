import assert from "node:assert/strict"
import { join } from "node:path"
import test from "node:test"

import { readLocalJson } from "./read-data.ts"

test("prerender treats only missing files as absent pages", async () => {
  const here = import.meta.dirname
  assert.equal(await readLocalJson(join(here, "missing.json")), undefined)
  await assert.rejects(readLocalJson(here), { code: "EISDIR" })
  await assert.rejects(readLocalJson(import.meta.filename), SyntaxError)
})
