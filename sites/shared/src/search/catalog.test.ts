import assert from "node:assert/strict"
import test from "node:test"

import { readIndex } from "../../../../cli/catalog/read-index.mts"
import { summarize } from "../lemma/summary.ts"
import { Topic } from "../lemma/topic.ts"
import { LemmaKind } from "../lemma/types.ts"
import { CatalogSort, listCatalog } from "./catalog.ts"
import type { CatalogLemma } from "./catalog.ts"

const FILTER = { sort: CatalogSort.AUTHORS, page: 1 }

function lemma(
  id: string,
  fingerprint: string,
  rest: Partial<CatalogLemma> = {}
): CatalogLemma {
  return {
    id,
    fingerprint,
    name: id,
    module: null,
    topic: Topic.LISTS,
    kind: LemmaKind.RATTLE,
    checked: false,
    statement: id,
    authors: 0,
    tags: [],
    paste: `use ${id}`,
    ...rest,
  }
}

const ONE_FACT_TWICE = [
  lemma("hidden", "same", {
    kind: LemmaKind.PRIVATE,
    paste: null,
    authors: 5,
  }),
  lemma("open", "same"),
  lemma("other", "different", { authors: 1 }),
]

test("a repeated statement is one row: the copy to use, with its twins", () => {
  const { items, total } = listCatalog(ONE_FACT_TWICE, FILTER)
  assert.equal(total, 2)
  assert.equal(items[0].id, "open")
  assert.equal(items[0].authors, 5)
  assert.equal(items[0].authorsId, "hidden")
  assert.deepEqual(
    items[0].twins.map(({ id }) => id),
    ["hidden"]
  )
})

test("a facet counts what a click on it will show", () => {
  const list = listCatalog(ONE_FACT_TWICE, FILTER)
  assert.equal(list.anyKind, 2)
  for (const kind of [LemmaKind.RATTLE, LemmaKind.PRIVATE]) {
    const { total } = listCatalog(ONE_FACT_TWICE, { ...FILTER, kind })
    assert.equal(list.kinds[kind], total)
  }
})

test("a catalog import keeps the required module parameters", () => {
  const card = readIndex("Adapter").find(
    ({ id }) => id === "solver_examples.Adapter.char_zero"
  )!
  const { items } = listCatalog(
    [{ ...summarize(card), fingerprint: card.fingerprint }],
    FILTER
  )
  assert.ok(items[0].paste)
  assert.ok(card.moduleParameters)
  assert.equal(items[0].moduleParameters, card.moduleParameters)
})
