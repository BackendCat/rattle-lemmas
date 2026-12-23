import assert from "node:assert/strict"
import { test } from "node:test"
import type { ProjectSummary } from "@site/shared/lemma"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { readProjectsSearch } from "./projects-search"
import { useProjectsTable } from "./projects-table"
import type { ProjectRow } from "./projects-table"

const PROJECTS: ProjectSummary[] = [
  project("ann/lists", { count: 9, stars: 2, licences: ["MIT"] }),
  project("bob/bits", {
    count: 7,
    stars: 50,
    pushedAt: "2026-12-22T10:00:00Z",
  }),
  project("ann/bytes", { count: 5, stars: 3, licences: ["MIT", "GPL-3.0"] }),
  project("cat/gone", { count: 1 }),
]

test("a group has the sums of its repositories and stands by them", () => {
  const [ann, bob, cat] = rowsOf("sort=-lemmas")

  assert.deepEqual(
    [ann, bob, cat].map((row) => row.getValue("repository")),
    ["ann", "bob", "cat"]
  )
  assert.equal(ann.getValue("lemmas"), 14)
  assert.equal(ann.getValue("stars"), 5)
  assert.equal(ann.getValue("licence"), "MIT, GPL-3.0")
  assert.equal(ann.subRows.length, 2)
})

test("a group counts only the repositories that pass the filters", () => {
  const [ann] = rowsOf("repository=bytes")

  assert.equal(ann.getValue("lemmas"), 5)
  assert.equal(ann.subRows.length, 1)
})

test("a repository GitHub does not have is last in both orders", () => {
  assert.equal(namesOf("group=off&sort=-stars").at(-1), "cat/gone")
  assert.equal(namesOf("group=off&sort=stars").at(-1), "cat/gone")
})

for (const [query, expected] of [
  ["group=off", "ann/lists bob/bits ann/bytes cat/gone"],
  ["group=off&sort=-stars&stars=1", "bob/bits ann/bytes ann/lists"],
  ["group=off&sort=repository&lemmas=5", "ann/bytes ann/lists bob/bits"],
  ["group=off&licence=GPL-3.0", "ann/bytes"],
  ["group=off&licence=none", "bob/bits cat/gone"],
  ["group=off&pushed=1", "bob/bits"],
  ["group=off&repository=ABOUT+BI", "bob/bits"],
])
  test(`?${query} shows ${expected}`, () => {
    assert.equal(namesOf(query).join(" "), expected)
  })

function namesOf(query: string) {
  return rowsOf(query).map((row) => row.getValue("repository"))
}

function rowsOf(query: string) {
  const search = readProjectsSearch(
    Object.fromEntries(new URLSearchParams(query))
  )
  const list = { projects: PROJECTS, githubReadOn: "2026-12-23" }
  let rows: ProjectRow[] = []

  function Table() {
    rows = useProjectsTable(list, search).getRowModel().rows
    return null
  }
  renderToStaticMarkup(createElement(Table))
  return rows
}

interface Facts {
  count: number
  stars?: number
  licences?: string[]
  pushedAt?: string
}

function project(
  repo: string,
  { count, stars, licences = [], pushedAt = "2026-12-20T10:00:00Z" }: Facts
): ProjectSummary {
  return {
    repo,
    licences,
    count,
    importable: 0,
    linkOnly: 0,
    github:
      stars === undefined
        ? null
        : { stars, pushedAt, description: `About ${repo.split("/")[1]}` },
  }
}
