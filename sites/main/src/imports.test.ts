import assert from "node:assert/strict"
import test from "node:test"
import { Topic, filesOf, pasteOf } from "@site/shared/lemma"
import { IndexState, QueryMode } from "@site/shared/search"
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from "@tanstack/react-router"
import { createElement } from "react"
import type { ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { repeatedProofs } from "../../shared/scripts/repeated-proofs.mts"
import { readIndex } from "../../../cli/catalog/read-index.mts"
import { installedShow } from "../../../cli/show/show.mts"
import { summarize } from "../../shared/src/lemma/summary.ts"
import { LemmaRow } from "./entities/lemma"
import { ResultRow } from "./features/search/ui/result-row"
import { Results } from "./features/search/ui/results"
import { LemmaPage } from "./pages/lemma/ui/lemma-page"
import { Answer } from "./pages/lemma/ui/answer"

const cards = readIndex()
const show = installedShow(cards)

async function render(element: ReactElement) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => element }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  })
  await router.load()
  return renderToStaticMarkup(createElement(RouterProvider, { router }))
}

function row(id: string) {
  return render(
    createElement(ResultRow, {
      id,
      result: { ...show(id)!, match: "name" },
      note: { module: null, topic: Topic.LISTS, authors: 0, shared: [] },
      selected: false,
      explainParameters: true,
      onSelect: () => {},
    })
  )
}

test("the page and search show the crate restriction on an export", async () => {
  const id = "Rattle.access.specs.Shape.with_operands"
  const lemma = show(id)!
  assert.ok(lemma.notice)
  const answer = await render(createElement(Answer, { lemma }))
  for (const html of [answer, await row(id)]) {
    assert.ok(html.includes(lemma.notice))
    assert.doesNotMatch(html, /does not export it/)
  }
})

test("a result without an import still warns about different premises", async () => {
  assert.match(await row("family.1"), /Premises or types differ/)
})

test("a previous miss cannot submit the wrong text while searching", async () => {
  const text = "older-query"
  const answer = {
    readAs: QueryMode.NAME,
    results: [],
    version: "test",
    rattleCommit: "test",
  }
  const view = (stale: boolean) =>
    render(
      createElement(Results, {
        stale,
        status: { state: IndexState.READY },
        indexBytes: 1,
        outcome: {
          text,
          mode: QueryMode.AUTO,
          reply: { found: { answer, notes: {} } },
        },
        selected: 0,
        rowId: String,
        onSelect: () => {},
        onTryUses: () => {},
      })
    )
  assert.match(await view(false), /goal=older-query/)
  assert.doesNotMatch(await view(true), /older-query/)
})

test("a shared proof can point to the reverse equality", async () => {
  const lemma = show("family.190")!
  const ready = repeatedProofs(cards).ready[lemma.id]
  assert.equal(ready.id, "rattle_lemmas.List.take-append-drop-take")
  const html = await render(createElement(Answer, { lemma, ready }))
  assert.match(html, /related lemma/i)
  assert.match(html, /setup/i)
  assert.ok(html.includes(ready.id))
  assert.doesNotMatch(html, /Import this one instead/)
})

test("a tactic replacement needs the example, not its dependencies", async () => {
  const id = "Rattle.core.crate.proofs.Numbers.Elementary.Nearest.Powers.order"
  const lemma = show(id)!
  assert.equal(lemma.instead?.id, "tactic.order")
  assert.ok(lemma.instead.imports.length)
  assert.ok(show(lemma.instead.id)!.examples[0])
  assert.deepEqual(filesOf(lemma), [])
  assert.equal(pasteOf(lemma), undefined)
  const page = createElement(LemmaPage, { lemma, gone: new Set<string>() })
  for (const html of [await render(page), await row(id)]) {
    assert.match(html, /href="\/lemma\/tactic\.order/)
    assert.match(html, /complete example/)
    assert.doesNotMatch(html, /Import this one instead|Try the complete file/)
  }
  const direct = show("native.List.length-reverse")!
  assert.deepEqual(filesOf(direct), [direct.imports.join("\n")])
})

test("links to definitions keep their module and search by use", async () => {
  const lemma = show("text.TextBytes.first_of_two")!
  const page = createElement(LemmaPage, { lemma, gone: new Set<string>() })
  const html = await render(page)
  assert.ok(html.includes("q=text.TextBytes.two_bytes&amp;as=uses"))
})

test("a short catalog tag also searches uses instead of lemma names", async () => {
  const card = cards.find(({ id }) => id === "text.TextBytes.first_of_two")!
  const lemma = summarize(card)
  assert.ok(lemma.tags.includes("two_bytes"))
  const html = await render(createElement(LemmaRow, { lemma }))
  assert.ok(html.includes("q=two_bytes&amp;as=uses"))
})
