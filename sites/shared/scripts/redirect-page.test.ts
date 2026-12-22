import assert from "node:assert/strict"
import test from "node:test"

import { redirectPage } from "./redirect-page.mts"

test("an old id leads to the page of the new one", () => {
  const page = redirectPage("rattle_lemmas.Slice.new")
  assert.match(page, /url=\/lemma\/rattle_lemmas\.Slice\.new\/"/)
  assert.match(page, /canonical" href="https:\/\/rattle-lemmas\.dev\/lemma\//)
})
