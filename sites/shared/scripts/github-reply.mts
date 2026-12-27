import assert from "node:assert/strict"

import type { GithubFacts } from "../src/lemma/github.ts"

export interface Repository {
  stargazerCount: number
  // Null for a repository without a commit.
  pushedAt: string | null
  description: string | null
}

// The answer comes from outside, so its shape is checked before it is written.
export function factsOf(
  repository: Repository | null | undefined
): GithubFacts | null {
  if (repository === null) return null
  assert.ok(repository, "GitHub omitted a repository")
  assert.ok(typeof repository.pushedAt === "string", "GitHub sent no push time")
  const { stargazerCount: stars, pushedAt, description } = repository
  assert.ok(Number.isInteger(stars), "GitHub sent stars that are no number")
  assert.ok(!Number.isNaN(Date.parse(pushedAt)), "GitHub sent no push time")
  assert.ok(description === null || typeof description === "string")
  return { stars, pushedAt, description: description?.trim() || null }
}
