import type { CatalogFilter, CatalogPage } from "./catalog.ts"
import { INDEX_PATH } from "./index-file.ts"
import { WorkerMessage } from "./protocol.ts"
import type {
  QueryAnswer,
  QueryMode,
  WorkerRequest,
  WorkerResponse,
} from "./protocol.ts"

export const IndexState = {
  IDLE: "IDLE",
  LOADING: "LOADING",
  READY: "READY",
  FAILED: "FAILED",
} as const
export type IndexState = (typeof IndexState)[keyof typeof IndexState]

export interface IndexStatus {
  state: IndexState
  message?: string
}

export type SearchReply = { found: QueryAnswer } | { error: string }

type Listener = (status: IndexStatus) => void
interface Pending {
  resolve: (answer: never) => void
  reject: (error: Error) => void
}

// One worker per page: the index is fetched and prepared once and shared by
// every search box on the page.
let worker: Worker | undefined
let status: IndexStatus = { state: IndexState.IDLE }
let seq = 0
const listeners = new Set<Listener>()
const pending = new Map<number, Pending>()

export function startIndex() {
  if (worker) return
  worker = new Worker(new URL("./search.worker.ts", import.meta.url), {
    type: "module",
  })
  worker.onmessage = (event: MessageEvent<WorkerResponse>) =>
    handleMessage(event.data)
  worker.onerror = (event) =>
    fail(event.message || "The search worker stopped.")
  worker.onmessageerror = () =>
    fail("The search worker sent an unreadable message.")
  setStatus({ state: IndexState.LOADING })
  send({ type: WorkerMessage.INIT, url: `/${INDEX_PATH}` })
}

// Drops the failed worker so the next start fetches and prepares again.
export function retryIndex() {
  worker?.terminate()
  worker = undefined
  startIndex()
}

export function subscribeIndex(listener: Listener) {
  listeners.add(listener)
  listener(status)
  return () => {
    listeners.delete(listener)
  }
}

export function runQuery(text: string, mode: QueryMode) {
  return ask<SearchReply>((id) => ({
    type: WorkerMessage.QUERY,
    seq: id,
    text,
    mode,
  }))
}

export function runList(filter: CatalogFilter) {
  return ask<CatalogPage>((id) => ({
    type: WorkerMessage.LIST,
    seq: id,
    filter,
  }))
}

function ask<TAnswer>(request: (id: number) => WorkerRequest) {
  startIndex()
  if (status.state === IndexState.FAILED)
    return Promise.reject<TAnswer>(new Error(status.message))
  seq += 1
  const id = seq
  send(request(id))
  return new Promise<TAnswer>((resolve, reject) =>
    pending.set(id, { resolve, reject })
  )
}

function send(request: WorkerRequest) {
  worker?.postMessage(request)
}

function handleMessage(message: WorkerResponse) {
  switch (message.type) {
    case WorkerMessage.READY:
      setStatus({ state: IndexState.READY })
      return
    case WorkerMessage.FAILED:
      fail(message.message)
      return
    case WorkerMessage.RESULT:
      settle(message.seq, { found: message.found })
      return
    case WorkerMessage.REJECTED:
      settle(message.seq, { error: message.error })
      return
    case WorkerMessage.LISTED:
      settle(message.seq, message.page)
  }
}

function settle(id: number, answer: SearchReply | CatalogPage) {
  pending.get(id)?.resolve(answer as never)
  pending.delete(id)
}

// Settles every waiting query, so no caller hangs on a dead worker.
function fail(message: string) {
  worker?.terminate()
  setStatus({ state: IndexState.FAILED, message })
  for (const { reject } of pending.values()) reject(new Error(message))
  pending.clear()
}

function setStatus(next: IndexStatus) {
  status = next
  for (const listener of listeners) listener(status)
}
