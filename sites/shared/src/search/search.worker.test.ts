import assert from "node:assert/strict"
import test from "node:test"
import { gzipSync } from "node:zlib"

import { WorkerMessage } from "./protocol.ts"
import type { WorkerResponse } from "./protocol.ts"

test("a card without sources fails startup even if ranking can use it", async (t) => {
  const header = { count: 1, reexports: {}, unlisted: {} }
  const card = {
    id: "Example.fact",
    name: "fact",
    names: [],
    kind: "rattle",
    statement: "True",
    imports: [],
    fingerprint: "test",
  }
  const data = [header, card].map((row) => JSON.stringify(row)).join("\n")
  t.mock.method(globalThis, "fetch", async () => new Response(gzipSync(data)))
  const first = Promise.withResolvers<WorkerResponse>()
  const worker = {
    postMessage: first.resolve,
    onmessage: (_event: { data: unknown }) => {},
  }
  // The module loader also looks up built-in constructors on self.
  Object.setPrototypeOf(worker, globalThis)
  Object.defineProperty(globalThis, "self", { configurable: true, value: worker })
  t.after(() => {
    Reflect.deleteProperty(globalThis, "self")
  })
  await import("./search.worker.ts")
  worker.onmessage({ data: { type: WorkerMessage.INIT, url: "/index" } })
  const response = await first.promise
  assert.equal(response.type, WorkerMessage.FAILED)
  assert.match(response.message, /filter/)
})

test("a failed worker rejects requests until a retry", async (t) => {
  const { runList } = await import("./search-client.ts")
  const sent: unknown[] = []
  let fail = () => {}
  class FakeWorker {
    onerror?: (event: { message: string }) => void
    postMessage(request: unknown) {
      sent.push(request)
      fail = () => this.onerror?.({ message: "index failure" })
    }
    terminate() {}
  }
  Object.defineProperty(globalThis, "Worker", {
    configurable: true,
    value: FakeWorker,
  })
  t.after(() => {
    Reflect.deleteProperty(globalThis, "Worker")
  })
  const list = () => runList({ sort: "authors", page: 1 })
  const pending = list()
  fail()
  await assert.rejects(pending, /index failure/)
  await assert.rejects(list(), /index failure/)
  assert.equal(sent.length, 2)
})
