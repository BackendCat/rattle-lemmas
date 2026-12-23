import type { Topic } from "../lemma/topic.ts"
import type { SearchAnswer } from "../lemma/types.ts"
import type { CatalogFilter, CatalogPage } from "./catalog.ts"

// How to read the query: the values of `find --as`, and the package's own
// guess.
export const QueryMode = {
  AUTO: "auto",
  GOAL: "goal",
  USES: "uses",
  NAME: "name",
} as const
export type QueryMode = (typeof QueryMode)[keyof typeof QueryMode]
export type ReadAs = Exclude<QueryMode, typeof QueryMode.AUTO>

// What the site shows beside a result and `find --json` does not carry.
export interface ResultNote {
  topic: Topic
  module: string | null
  authors: number
  // Definitions the result shares with the query.
  shared: string[]
}

export interface QueryAnswer {
  // The same object as `find --json`; the package types readAs as a string.
  answer: SearchAnswer & { readAs: ReadAs }
  notes: Record<string, ResultNote>
}

export const WorkerMessage = {
  INIT: "INIT",
  QUERY: "QUERY",
  LIST: "LIST",
  READY: "READY",
  FAILED: "FAILED",
  RESULT: "RESULT",
  REJECTED: "REJECTED",
  LISTED: "LISTED",
} as const

export type WorkerRequest =
  | { type: typeof WorkerMessage.INIT; url: string }
  | {
      type: typeof WorkerMessage.QUERY
      seq: number
      text: string
      mode: QueryMode
    }
  | { type: typeof WorkerMessage.LIST; seq: number; filter: CatalogFilter }

export type WorkerResponse =
  | { type: typeof WorkerMessage.READY; prepareMs: number }
  | { type: typeof WorkerMessage.FAILED; message: string }
  | { type: typeof WorkerMessage.RESULT; seq: number; found: QueryAnswer }
  | { type: typeof WorkerMessage.REJECTED; seq: number; error: string }
  | { type: typeof WorkerMessage.LISTED; seq: number; page: CatalogPage }
