import { isEvidence } from "../lemma/identity.ts"
import type { LemmaKind, LemmaSummary, LemmaTwin } from "../lemma/types.ts"
import type { Topic } from "../lemma/topic.ts"

export const CatalogSort = {
  AUTHORS: "authors",
  NAME: "name",
} as const
export type CatalogSort = (typeof CatalogSort)[keyof typeof CatalogSort]

export interface CatalogFilter {
  kind?: LemmaKind | undefined
  topic?: Topic | undefined
  checked?: boolean | undefined
  find?: string | undefined
  sort: CatalogSort
  page: number
}

// The fingerprint is the same for the same statement.
export interface CatalogLemma extends LemmaSummary {
  fingerprint: string
}
export interface CatalogItem extends LemmaSummary {
  authorsId: string
  twins: LemmaTwin[]
}

export interface CatalogPage {
  items: CatalogItem[]
  total: number
  pages: number
  kinds: Partial<Record<LemmaKind, number>>
  topics: Partial<Record<Topic, number>>
  // What is left with that filter off. A repeated statement can be of two
  // kinds, so this is less than the sum.
  anyKind: number
  anyTopic: number
  checked: number
}

const PAGE_SIZE = 20

// A statement kept in several places is one lemma: the list shows the copy that
// is easiest to use and names the others. Each facet counts what the other
// filters leave, so a number says how many lemmas a click will show.
export function listCatalog(
  lemmas: CatalogLemma[],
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
  const kindFits = (lemma: LemmaSummary) => !kind || lemma.kind === kind
  const topicFits = (lemma: LemmaSummary) => !topic || lemma.topic === topic
  const checkedFits = (lemma: LemmaSummary) => !checked || lemma.checked

  const ofAnyKind = found.filter(
    (lemma) => topicFits(lemma) && checkedFits(lemma)
  )
  const ofAnyTopic = found.filter(
    (lemma) => kindFits(lemma) && checkedFits(lemma)
  )
  const checkedOnes = found.filter(
    (lemma) => kindFits(lemma) && topicFits(lemma) && lemma.checked
  )
  const matching = Map.groupBy(ofAnyKind.filter(kindFits), fingerprintOf)

  const items = [...matching.values()]
    .map(together)
    .sort(sort === CatalogSort.NAME ? byName : byAuthors)
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const start = (Math.min(page, pages) - 1) * PAGE_SIZE
  return {
    items: items.slice(start, start + PAGE_SIZE),
    total: items.length,
    pages,
    kinds: countBy(ofAnyKind, (lemma) => lemma.kind),
    topics: countBy(ofAnyTopic, (lemma) => lemma.topic),
    anyKind: countStatements(ofAnyKind),
    anyTopic: countStatements(ofAnyTopic),
    checked: countStatements(checkedOnes),
  }
}

function fingerprintOf({ fingerprint }: CatalogLemma) {
  return fingerprint
}

function countStatements(lemmas: CatalogLemma[]) {
  return new Set(lemmas.map(fingerprintOf)).size
}

function countBy<TGroup extends string>(
  lemmas: CatalogLemma[],
  groupOf: (lemma: CatalogLemma) => TGroup
) {
  return Object.fromEntries(
    [...Map.groupBy(lemmas, groupOf)].map(([group, members]) => [
      group,
      countStatements(members),
    ])
  ) as Partial<Record<TGroup, number>>
}

// One item for all copies of a statement, with the most authors any of them
// has.
function together(copies: CatalogLemma[]): CatalogItem {
  const [{ fingerprint: _, ...lemma }, ...others] = copies.toSorted(byUse)
  const source = others.reduce(
    (best, other) => (other.authors > best.authors ? other : best),
    lemma
  )
  return {
    ...lemma,
    authors: source.authors,
    authorsId: source.id,
    twins: others
      .filter(({ id }) => !isEvidence(id))
      .map(({ id, name, kind }) => ({ id, name, kind })),
  }
}

// Which copy stands for the rest: a named one, checked here, open to import.
function byUse(one: LemmaSummary, other: LemmaSummary) {
  return (
    unnamedLast(one, other) ||
    Number(other.checked) - Number(one.checked) ||
    usableFirst(one, other)
  )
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
