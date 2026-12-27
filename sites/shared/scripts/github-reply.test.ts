import assert from "node:assert/strict"
import test from "node:test"

import { factsOf } from "./github-reply.mts"

test("only an explicit null repository means the source is gone", () => {
  const repository = {
    pushedAt: "2026-01-02T03:04:05Z",
    stargazerCount: 0,
    description: null,
  }
  assert.deepEqual(factsOf(repository), {
    pushedAt: repository.pushedAt,
    stars: 0,
    description: null,
  })
  assert.equal(factsOf(null), null)
  assert.throws(() => factsOf(undefined))
  assert.throws(() => factsOf({ ...repository, pushedAt: null }))
  assert.throws(() => factsOf(JSON.parse("{}")))
})
