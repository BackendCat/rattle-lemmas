import { isEvidence } from "../lemma/identity.ts"
import type { LemmaKind, LemmaSummary } from "../lemma/types.ts"
import type { Topic } from "../lemma/topic.ts"

export const CatalogSort = {
  AUTHORS: "authors",
  NAME: "name",
} as const
export type CatalogSort = (typeof CatalogSort)[keyof typeof CatalogSort]

export type CatalogFilter = {
  kind?: LemmaKind | undefined
  topic?: Topic | undefined
  checked?: boolean | undefined
  find?: string | undefined
  sort: CatalogSort
  page: number
}

export type CatalogPage = {
  items: LemmaSummary[]
  total: number
  pages: number
  kinds: Partial<Record<LemmaKind, number>>
  topics: Partial<Record<Topic, number>>
  checked: number
}

const PAGE_SIZE = 20

// Each facet counts what the other filters leave, so a number says how many
// lemmas a click will show.
export function listCatalog(
  lemmas: LemmaSummary[],
  { kind, topic, checked, find, sort, page }: CatalogFilter
): CatalogPage {
  const needle = find?.trim().toLowerCase()
  const found = needle
    ? lemmas.filter(
        ({ id, statement }) =>
          id.toLowerCase().includes(needle) ||
          statement?.toLowerCase().includes(needle)
      )
    : lemmas
  const kinds: CatalogPage["kinds"] = {}
  const topics: CatalogPage["topics"] = {}
  let checkedCount = 0
  const matching: LemmaSummary[] = []
  for (const lemma of found) {
    const kindFits = !kind || lemma.kind === kind
    const topicFits = !topic || lemma.topic === topic
    const checkedFits = !checked || lemma.checked
    if (topicFits && checkedFits)
      kinds[lemma.kind] = (kinds[lemma.kind] ?? 0) + 1
    if (kindFits && checkedFits)
      topics[lemma.topic] = (topics[lemma.topic] ?? 0) + 1
    if (kindFits && topicFits && lemma.checked) checkedCount += 1
    if (kindFits && topicFits && checkedFits) matching.push(lemma)
  }
  matching.sort(sort === CatalogSort.NAME ? byName : byAuthors)
  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE))
  const start = (Math.min(page, pages) - 1) * PAGE_SIZE
  return {
    items: matching.slice(start, start + PAGE_SIZE),
    total: matching.length,
    pages,
    kinds,
    topics,
    checked: checkedCount,
  }
}

function byName(one: LemmaSummary, other: LemmaSummary) {
  return unnamedLast(one, other) || one.name.localeCompare(other.name)
}

function byAuthors(one: LemmaSummary, other: LemmaSummary) {
  return (
    unnamedLast(one, other) ||
    other.authors - one.authors ||
    usableFirst(one, other) ||
    one.name.localeCompare(other.name)
  )
}

function usableFirst(one: LemmaSummary, other: LemmaSummary) {
  return Number(one.paste === null) - Number(other.paste === null)
}

function unnamedLast(one: LemmaSummary, other: LemmaSummary) {
  return Number(isEvidence(one.id)) - Number(isEvidence(other.id))
}
