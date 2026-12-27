/// <reference lib="webworker" />
import { authorsOf, moduleOf } from "../lemma/identity.ts"
import { isListed, summarize } from "../lemma/summary.ts"
import { topicOf } from "../lemma/topic.ts"
import {
  PackageMode,
  createPlanner,
  createReplies,
  normalizeQuery,
  searchError,
} from "../package.ts"
import type { IndexCard, Query, SearchResult } from "../package.ts"
import { sha256Hex } from "../sha256.ts"
import { listCatalog } from "./catalog.ts"
import type { CatalogLemma } from "./catalog.ts"
import { readIndexFile } from "./index-file.ts"
import type { LemmaIndex } from "./index-file.ts"
import { QueryMode, WorkerMessage } from "./protocol.ts"
import type {
  QueryAnswer,
  ResultNote,
  WorkerRequest,
  WorkerResponse,
} from "./protocol.ts"

// The package's own ranking runs here unchanged. Preparing it describes every
// statement once, which takes seconds, so it stays off the main thread.
// Queries that arrive earlier wait for the prepared search.
interface Prepared {
  plan: ReturnType<typeof createPlanner>
  search: ReturnType<typeof createReplies>
  byId: Map<string, IndexCard>
}
let listed: Promise<CatalogLemma[]> | undefined
let prepared: Promise<Prepared> | undefined

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data
  switch (request.type) {
    case WorkerMessage.INIT: {
      const loaded = load(request.url)
      listed = loaded.then(catalogLemmas)
      prepared = Promise.all([loaded, listed]).then(([index]) => prepare(index))
      prepared.catch(reportFailure)
      return
    }
    // The catalog needs only the cards, so it does not wait for the ranking.
    case WorkerMessage.LIST: {
      const { seq, filter } = request
      listed
        ?.then((lemmas) => {
          const page = listCatalog(lemmas, filter)
          post({ type: WorkerMessage.LISTED, seq, page })
        }, ignoreFailure)
        .catch(reportFailure)
      return
    }
    case WorkerMessage.QUERY: {
      const { seq, text, mode } = request
      // Invalid input is answered at once, without waiting for the index.
      const error = searchError(text)
      if (error) {
        post({ type: WorkerMessage.REJECTED, seq, error })
        return
      }
      prepared
        ?.then((index) => {
          const found = answerQuery(index, text, mode)
          post({ type: WorkerMessage.RESULT, seq, found })
        }, ignoreFailure)
        .catch(reportFailure)
    }
  }
}

function catalogLemmas({ cards }: LemmaIndex): CatalogLemma[] {
  return cards
    .filter(isListed)
    .map((card) => ({ ...summarize(card), fingerprint: card.fingerprint }))
}

// The failed load is reported once, where it started.
function ignoreFailure() {}

function reportFailure(error: unknown) {
  post({ type: WorkerMessage.FAILED, message: String(error) })
}

async function load(url: string) {
  const response = await fetch(url)
  if (!response.ok || !response.body)
    throw new Error(`Index request failed: ${response.status}`)
  return readIndexFile(response.body)
}

async function prepare({ header, cards }: LemmaIndex): Promise<Prepared> {
  // Lists that are already waiting go first: preparing blocks for seconds.
  await new Promise((resolve) => setTimeout(resolve))
  const started = performance.now()
  const { reexports, unlisted } = header
  const index = {
    plan: createPlanner(cards, exportedNames(header)),
    search: createReplies(cards, sha256Hex, header, reexports, unlisted),
    byId: new Map(cards.map((card) => [card.id, card])),
  }
  post({
    type: WorkerMessage.READY,
    prepareMs: performance.now() - started,
  })
  return index
}

function exportedNames({ reexports, unlisted }: LemmaIndex["header"]) {
  const names = Object.entries(unlisted).flatMap(([module, members]) =>
    members.map((name) => `${module}.${name}`)
  )
  return [...names, ...Object.keys(reexports)]
}

function answerQuery(
  { plan, search, byId }: Prepared,
  text: string,
  mode: QueryMode
): QueryAnswer {
  const query = plan(text, mode === QueryMode.AUTO ? undefined : mode)
  const answer = search(query)
  const wanted = new Set(definitionsIn(query))
  return {
    answer,
    notes: Object.fromEntries(
      answer.results.map((result) => [result.id, note(result, byId, wanted)])
    ),
  }
}

function definitionsIn(query: Query): readonly string[] {
  switch (query.mode) {
    case PackageMode.NAME:
      return []
    case PackageMode.USES:
      return query.names
    case PackageMode.GOAL:
      return (
        query.names ?? normalizeQuery(query.statement ?? "").split(/[\s()]+/)
      )
  }
}

function note(
  result: SearchResult,
  byId: Map<string, IndexCard>,
  wanted: Set<string>
): ResultNote {
  const { names = [], sources = [] } = byId.get(result.id) ?? {}
  const module = moduleOf(result)
  const shortNames = names.map((name) => name.split(".").at(-1) ?? name)
  return {
    module,
    topic: topicOf({ module, uses: names }),
    authors: authorsOf(sources),
    shared: [...new Set([...names, ...shortNames])].filter((name) =>
      wanted.has(name)
    ),
  }
}

function post(message: WorkerResponse) {
  self.postMessage(message)
}
