// Reads which category Rattle Index gives to every listed project and writes
// it to one committed file, which the build reads.
// When Rattle Index does not answer the file stays as it was.
// Usage: pnpm snapshot:categories
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { RATTLE_INDEX_URL } from "../src/config/constants.ts"
import type {
  RattleIndexEntry,
  RattleIndexSnapshot,
} from "../src/lemma/rattle-index.ts"
import type { ProjectList } from "../src/lemma/types.ts"
import { DATA, RATTLE_INDEX_SNAPSHOT } from "./paths.mts"

const TIMEOUT_MS = 60_000
const GITHUB = "https://github.com/"
const PAGE = /^[\w./~-]+$/
const MAX_TITLE_LENGTH = 60

const { projects } = JSON.parse(
  readFileSync(join(DATA, "data/projects.json"), "utf8")
) as ProjectList

const response = await fetch(`${RATTLE_INDEX_URL}index.json`, {
  signal: AbortSignal.timeout(TIMEOUT_MS),
})
assert.ok(response.ok, `Rattle Index answered ${response.status}`)
const index: unknown = await response.json()

const titles = new Map(
  listIn(index, "categories").map((category) => [
    textIn(category, "id"),
    textIn(category, "title"),
  ])
)
const entries = new Map(
  listIn(index, "entries").map((entry) => [
    textIn(entry, "repo").replace(GITHUB, "").toLowerCase(),
    entry,
  ])
)

const repositories: Record<string, RattleIndexEntry> = {}
for (const { repo } of projects.toSorted((one, other) =>
  one.repo < other.repo ? -1 : 1
)) {
  const entry = entries.get(repo.toLowerCase())
  if (entry) repositories[repo] = read(entry)
}
const found = Object.keys(repositories).length
assert.ok(found, "Rattle Index lists none of the projects")

const day = textIn(index, "generated_at").slice(0, 10)
assert.match(day, /^\d{4}-\d{2}-\d{2}$/)
const snapshot: RattleIndexSnapshot = { madeOn: day, repositories }
writeFileSync(RATTLE_INDEX_SNAPSHOT, `${JSON.stringify(snapshot, null, 2)}\n`)
console.log(`Rattle Index lists ${found} of ${projects.length} projects`)

// The answer comes from outside, and both values reach a page.
function read(entry: unknown): RattleIndexEntry {
  const category = titles.get(textIn(entry, "category"))
  const page = textIn(entry, "page")
  assert.ok(category && category.length <= MAX_TITLE_LENGTH, "Unknown category")
  assert.ok(page.startsWith(RATTLE_INDEX_URL), `Unexpected page ${page}`)
  assert.match(page.slice(RATTLE_INDEX_URL.length), PAGE)
  return { category, page }
}

function listIn(value: unknown, key: string): unknown[] {
  const list = fieldOf(value, key)
  assert.ok(Array.isArray(list), `Rattle Index sent no list of ${key}`)
  return list
}

function textIn(value: unknown, key: string) {
  const text = fieldOf(value, key)
  assert.ok(typeof text === "string", `Rattle Index sent no text for ${key}`)
  return text
}

function fieldOf(value: unknown, key: string): unknown {
  assert.ok(typeof value === "object" && value !== null)
  return Object.entries(value).find(([name]) => name === key)?.[1]
}
