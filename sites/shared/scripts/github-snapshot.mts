// Asks GitHub for the stars, the last push and the description of every listed
// project and writes them to one committed file, which the build reads.
// When GitHub does not answer the file stays as it was.
// Usage: GITHUB_TOKEN=$(gh auth token) pnpm snapshot
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import type { GithubFacts, GithubSnapshot } from "../src/lemma/github.ts"
import type { ProjectList } from "../src/lemma/types.ts"
import { DATA, GITHUB_SNAPSHOT } from "./paths.mts"

const ENDPOINT = "https://api.github.com/graphql"
const BATCH_SIZE = 50
const TIMEOUT_MS = 30_000
const REPOSITORY_NAME = /^[\w.-]+\/[\w.-]+$/

interface Reply {
  data?: Record<string, Repository | null>
  errors?: { type?: string; message: string }[]
}
interface Repository {
  stargazerCount: number
  // Null for a repository without a commit.
  pushedAt: string | null
  description: string | null
}

const token = process.env.GITHUB_TOKEN
assert.ok(token, "Set GITHUB_TOKEN. A token without any scope is enough.")

const { projects } = JSON.parse(
  readFileSync(join(DATA, "data/projects.json"), "utf8")
) as ProjectList
const names = projects.map(({ repo }) => repo).sort()

const repositories: GithubSnapshot["repositories"] = {}
for (let start = 0; start < names.length; start += BATCH_SIZE) {
  Object.assign(
    repositories,
    await readBatch(names.slice(start, start + BATCH_SIZE))
  )
}

const snapshot: GithubSnapshot = {
  takenOn: new Date().toISOString().slice(0, 10),
  repositories,
}
writeFileSync(GITHUB_SNAPSHOT, `${JSON.stringify(snapshot, null, 2)}\n`)
const gone = names.filter((name) => !repositories[name])
console.log(`Read ${names.length} repositories, ${gone.length} not found`)
for (const name of gone) console.log(`  ${name}`)

async function readBatch(batch: string[]) {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "user-agent": "rattle-lemmas-site",
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({ query: queryFor(batch) }),
  })
  assert.ok(response.ok, `GitHub answered ${response.status}`)

  const { data, errors = [] } = (await response.json()) as Reply
  // A repository that is gone is an answer; anything else would write a file
  // with holes in it.
  const failure = errors.find(({ type }) => type !== "NOT_FOUND")
  assert.ok(data && !failure, failure?.message ?? "GitHub sent no data")
  return Object.fromEntries(
    batch.map((name, index) => [name, factsOf(data[alias(index)])])
  )
}

function queryFor(batch: string[]) {
  const fields = batch.map((repository, index) => {
    assert.match(repository, REPOSITORY_NAME)
    const [owner, name] = repository.split("/")
    return `${alias(index)}: repository(owner: "${owner}", name: "${name}") { stargazerCount pushedAt description }`
  })
  return `{ ${fields.join("\n")} }`
}

function alias(index: number) {
  return `r${index}`
}

// The answer comes from outside, so its shape is checked before it is written.
function factsOf(repository: Repository | null): GithubFacts | null {
  if (!repository?.pushedAt) return null
  const { stargazerCount: stars, pushedAt, description } = repository
  assert.ok(Number.isInteger(stars), "GitHub sent stars that are no number")
  assert.ok(!Number.isNaN(Date.parse(pushedAt)), "GitHub sent no push time")
  assert.ok(description === null || typeof description === "string")
  return { stars, pushedAt, description: description?.trim() || null }
}
