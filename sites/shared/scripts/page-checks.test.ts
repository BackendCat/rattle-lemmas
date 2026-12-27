import assert from "node:assert/strict"
import test from "node:test"

import { readIndex } from "../../../cli/catalog/read-index.mts"
import { createShow } from "../../../cli/show/show.mts"
import { allProjects, copiesMatch } from "./page-checks.mts"

test("one working button cannot stand in for a missing or idle one", () => {
  const lemma = createShow(readIndex())("native.List.length-reverse")!
  const values: [string, string][] = [
    ["import line", lemma.imports.join("\n")],
    ["setup commands", lemma.steps.join("\n")],
    ["project settings", JSON.stringify(lemma.project, null, 2)],
    ["complete file", lemma.imports.join("\n")],
  ]
  const printed = values.map(([, text]) => text).join("\n")
  const matches = (rows: [string, string][]) => copiesMatch(lemma, printed, rows)
  assert.ok(matches(values))
  assert.ok(!matches(values.slice(1)))
  assert.ok(!matches([...values, values[0]]))
  values[1][1] = values[0][1]
  assert.ok(!matches(values))
})

test("a project table must have a visible link to every repository", () => {
  const projects = ["one/first", "one/second"]
  const links = ["/projects/one/second/", "/projects/one/first/"]
  assert.ok(allProjects(projects, links))
  assert.ok(!allProjects(projects, []))
  assert.ok(!allProjects(projects, [links[0], links[0]]))
})
