// How often people prove what is proved already, counted in facts and people.
import type { Lemma as IndexCard } from "../../../cli/catalog/card.mts"
import { isUpstream, ownerOf } from "../src/lemma/identity.ts"
import { isListed } from "../src/lemma/summary.ts"
import { LemmaKind } from "../src/lemma/types.ts"
import type { LemmaSource, RepeatedFacts } from "../src/lemma/types.ts"

type ReplacementOf = (card: IndexCard) => IndexCard | undefined

export function repeatedFacts(
  records: IndexCard[],
  replacementOf: ReplacementOf
): RepeatedFacts {
  const facts = factsIn(records.filter(isListed), replacementOf)
    .map((cards) => ({ cards, authors: ownersOf(cards) }))
    .filter(({ authors }) => authors.size)
  const shared = facts.filter(({ authors }) => authors.size > 1)
  return {
    // Rattle's own proof is the first one. Without it one author was first,
    // and all others repeated the work.
    proofs: facts.reduce(
      (sum, { cards, authors }) =>
        sum + authors.size - (cards.some(isInRattle) ? 0 : 1),
      0
    ),
    facts: shared.length,
    answered: shared.filter(({ cards }) =>
      cards.some((card) => isReady(card) || replacementOf(card))
    ).length,
    authors: new Set(facts.flatMap(({ authors }) => [...authors])).size,
  }
}

// For each lemma that people proved and nobody can import: another lemma of the
// same fact that is ready to use.
export function readyLemmas(
  records: IndexCard[],
  replacementOf: ReplacementOf
): Map<string, IndexCard> {
  const readyFor = (card: IndexCard) =>
    isReady(card) ? card : replacementOf(card)
  return new Map(
    factsIn(records.filter(isListed), replacementOf).flatMap((cards) => {
      const ready = cards.flatMap((card) => readyFor(card) ?? [])
      if (!ready.length) return []
      return cards
        .filter((card) => !readyFor(card) && communitySources(card).length)
        .map((card): [string, IndexCard] => [
          card.id,
          ready.find(({ statement }) => statement === card.statement) ??
            ready[0],
        ])
    })
  )
}

// The index can keep one fact as several lemmas: private and public, for two
// spellings, or for both directions of an equivalence. They are one fact when
// the statement, the replacement or the very same proof is shared.
function factsIn(cards: IndexCard[], replacementOf: ReplacementOf) {
  const parents = new Map<string, string>()
  const rootOf = (key: string): string => {
    const parent = parents.get(key)
    return parent === undefined ? key : rootOf(parent)
  }
  const join = (one: string, other: string) => {
    const [root, otherRoot] = [rootOf(one), rootOf(other)]
    if (root !== otherRoot) parents.set(root, otherRoot)
  }

  for (const card of cards) {
    const own = `card ${card.id}`
    const replacement = replacementOf(card)
    join(own, `statement ${card.fingerprint}`)
    if (replacement) join(own, `card ${replacement.id}`)
    for (const place of communitySources(card))
      join(own, `proof ${place.repo}/${place.path}:${place.line}`)
  }
  return [...Map.groupBy(cards, ({ id }) => rootOf(`card ${id}`)).values()]
}

function ownersOf(cards: IndexCard[]) {
  return new Set(cards.flatMap(communitySources).map(ownerOf))
}

function communitySources({ sources }: IndexCard): LemmaSource[] {
  return sources.filter((source) => !isUpstream(source))
}

function isInRattle({ kind }: IndexCard) {
  return kind === LemmaKind.RATTLE || kind === LemmaKind.PRIVATE
}

function isReady({ kind }: IndexCard) {
  return kind !== LemmaKind.PRIVATE && kind !== LemmaKind.LINK_ONLY
}
