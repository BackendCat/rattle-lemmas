import assert from "node:assert/strict"
import { test } from "node:test"

import { ProjectColumn } from "../config/columns"
import {
  nextSort,
  openOwners,
  readProjectsSearch,
  readSort,
  toggleGrouping,
  toggleOwner,
  writeSort,
} from "./projects-search"

test("an address keeps what the table knows and drops the rest", () => {
  const known = {
    sort: "-stars",
    group: "off",
    open: "ann,bob",
    lemmas: "5",
    licence: "MIT",
  }

  assert.deepEqual(
    readProjectsSearch({ ...known, stars: "7", pushed: "soon", page: "2" }),
    known
  )
  assert.deepEqual(readProjectsSearch({ sort: "-size", group: "on" }), {})
})

test("a second click on a column turns its order round", () => {
  const { STARS, REPOSITORY } = ProjectColumn
  const usual = readSort({})
  const byStars = nextSort(usual, STARS)

  assert.equal(writeSort(usual), undefined)
  assert.equal(writeSort(byStars), "-stars")
  assert.equal(writeSort(nextSort(byStars, STARS)), "stars")
  assert.equal(writeSort(nextSort(byStars, REPOSITORY)), "repository")
})

test("grouping and open groups come and go from the address", () => {
  const opened = toggleOwner(toggleOwner({}, "ann"), "bob")

  assert.deepEqual([...openOwners(opened)], ["ann", "bob"])
  assert.equal(toggleOwner(opened, "ann").open, "bob")
  assert.equal(toggleOwner(toggleOwner({}, "ann"), "ann").open, undefined)
  assert.equal(toggleGrouping({}).group, "off")
  assert.equal(toggleGrouping({ group: "off" }).group, undefined)
})
