import assert from "node:assert/strict"
import { test } from "node:test"

import type { IndexCard } from "../src/package.ts"
import { readyLemmas, repeatedFacts } from "./repeated-facts.mts"

test("every proof of a lemma of Rattle is a repeat, an author counts once", () => {
  const cards = [card("a", "rattle", ["ann/x", "ann/y", "bob/x"])]
  assert.deepEqual(count(cards), {
    proofs: 2,
    facts: 1,
    answered: 1,
    authors: 2,
  })
})

test("the first author of a fact that Rattle lacks repeats nothing", () => {
  const cards = [card("a", "link-only", ["ann/x", "bob/x", "cat/x"])]
  assert.deepEqual(count(cards), {
    proofs: 2,
    facts: 1,
    answered: 0,
    authors: 3,
  })
})

test("a fact that one author proved is not among the shared ones", () => {
  const cards = [card("a", "tactic", ["ann/x"]), card("b", "rattle", ["bob/x"])]
  assert.deepEqual(count(cards), {
    proofs: 1,
    facts: 0,
    answered: 0,
    authors: 2,
  })
})

test("a private lemma and its replacement are one fact with an answer", () => {
  const cards = [
    card("private", "rattle-private", ["ann/x", "bob/x"]),
    card("public", "rattle-lemmas", ["ann/x"]),
  ]
  assert.deepEqual(count(cards, { private: "public" }), {
    proofs: 2,
    facts: 1,
    answered: 1,
    authors: 2,
  })
})

test("two lemmas with the same proof are one fact", () => {
  const cards = [
    card("a", "link-only", ["ann/x", "bob/x"]),
    card("b", "tactic", ["bob/x", "cat/x"]),
  ]
  assert.deepEqual(count(cards), {
    proofs: 2,
    facts: 1,
    answered: 1,
    authors: 3,
  })
})

test("evidence of a lemma and the proof in Rattle add nobody", () => {
  const cards = [
    card("a", "rattle", ["anthropics/rattle", "ann/x"]),
    { ...card("family.1", "rattle", ["bob/x"]), declaration: "a" },
  ]
  assert.equal(count(cards).authors, 1)
})

test("a lemma without an import names the ready one of the same fact", () => {
  const cards = [
    card("a", "link-only", ["ann/x", "bob/x"]),
    card("b", "tactic", ["bob/x"]),
    card("c", "link-only", ["cat/x"]),
    card("d", "rattle-private", ["anthropics/rattle"]),
    card("e", "rattle", ["anthropics/rattle"]),
  ]
  const ready = readyLemmas(cards, () => undefined)
  assert.deepEqual(
    [...ready].map(([id, { id: use }]) => [id, use]),
    [["a", "b"]]
  )
})

function count(cards: IndexCard[], replacements: Record<string, string> = {}) {
  return repeatedFacts(cards, ({ id }) =>
    cards.find((other) => other.id === replacements[id])
  )
}

// Only what the count reads.
function card(id: string, kind: string, repos: string[]) {
  const sources = repos.map((repo) => ({ repo, path: "Lib.antt", line: 1 }))
  return { id, kind, fingerprint: id, sources } as unknown as IndexCard
}
