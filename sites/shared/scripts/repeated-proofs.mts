// The lemmas people proved again in their own projects, seen from the lemma and
// from the project. Everything comes from the published sources of a card.
import type { Lemma as IndexCard } from "../../../cli/catalog/card.mts"
import { createResolver } from "../../../cli/show/resolve.mts"
import { isUpstream } from "../src/lemma/identity.ts"
import { sourceUrl } from "../src/lemma/source-url.ts"
import { isListed, summarize } from "../src/lemma/summary.ts"
import { MIN_TOP_AUTHORS } from "../src/lemma/types.ts"
import type {
  LemmaSource,
  Project,
  ProjectLemma,
  TopLemma,
} from "../src/lemma/types.ts"
import { readyLemmas, repeatedFacts } from "./repeated-facts.mts"

export function repeatedProofs(records: IndexCard[]) {
  const replacementOf = createReplacements(records)
  const cards = records
    .filter(isListed)
    .filter((card) => !isTwin(card, replacementOf(card)))
  const ready = readyLemmas(records, replacementOf)
  const readyFor = (card: IndexCard) =>
    replacementOf(card) ?? ready.get(card.id)
  return {
    top: topLemmas(cards, readyFor),
    projects: projectsOf(cards, readyFor),
    repeated: repeatedFacts(records, replacementOf),
    ready: Object.fromEntries(
      [...ready].map(([id, card]) => [id, summarize(card)])
    ),
  }
}

type Replacements = ReturnType<typeof createReplacements>

function createReplacements(records: IndexCard[]) {
  const resolve = createResolver(records)
  return (card: IndexCard) => resolve(card).copy
}

// A private lemma and its public replacement can carry the same proofs. Then
// only the one a reader can use is listed.
function isTwin(card: IndexCard, replacement: IndexCard | undefined) {
  if (!replacement) return false
  const places = new Set(replacement.sources.map(sourceUrl))
  return card.sources
    .filter((source) => !isUpstream(source))
    .every((source) => places.has(sourceUrl(source)))
}

function topLemmas(cards: IndexCard[], readyFor: Replacements) {
  return cards
    .map((card): TopLemma => {
      const replacement = readyFor(card)
      const summary = summarize(card)
      return {
        ...summary,
        ...("moduleParameters" in card &&
          typeof card.moduleParameters === "string" && {
            moduleParameters: card.moduleParameters,
          }),
        ...(replacement && {
          instead: replacement.id,
          paste: summarize(replacement).paste,
        }),
      }
    })
    .filter(({ authors }) => authors >= MIN_TOP_AUTHORS)
    .sort(
      (one, other) =>
        other.authors - one.authors || one.name.localeCompare(other.name, "en")
    )
}

function projectsOf(cards: IndexCard[], readyFor: Replacements): Project[] {
  const found = new Map<
    string,
    { licences: Set<string>; lemmas: ProjectLemma[] }
  >()
  for (const card of cards) {
    const sources = card.sources.filter((source) => !isUpstream(source))
    const ready = Boolean(summarize(readyFor(card) ?? card).paste)
    for (const [repo, places] of Map.groupBy(
      sources,
      (source) => source.repo
    )) {
      const project = found.get(repo) ?? {
        licences: new Set(),
        lemmas: [],
      }
      found.set(repo, project)
      for (const { licence } of places)
        if (licence) project.licences.add(licence)
      project.lemmas.push({
        ...summarize(card),
        ready,
        places: places.map(placeOf),
      })
    }
  }
  return [...found]
    .map(([repo, { licences, lemmas }]) => ({
      repo,
      licences: [...licences],
      lemmas: lemmas.sort((one, other) =>
        one.name.localeCompare(other.name, "en")
      ),
    }))
    .sort(
      (one, other) =>
        other.lemmas.length - one.lemmas.length ||
        one.repo.localeCompare(other.repo, "en")
    )
}

function placeOf({ repo, commit, path, line, licence }: LemmaSource) {
  return { repo, commit, path, line, licence }
}
