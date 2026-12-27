import assert from "node:assert/strict"
import test from "node:test"
import { Topic } from "@site/shared/lemma"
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

import { readIndex } from "../../../cli/catalog/read-index.mts"
import { installedShow } from "../../../cli/show/show.mts"
import { ResultRow } from "./features/search/ui/result-row"
import { Results } from "./features/search/ui/results"
import { Answer } from "./pages/lemma/ui/answer"

const show = installedShow(readIndex())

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
