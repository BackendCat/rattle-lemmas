import assert from "node:assert/strict"
import test from "node:test"
import { gzipSync } from "node:zlib"

import { readIndexFile } from "./index-file.ts"

const HEADER = {
  version: "0.1.1",
  rattleCommit: "abc",
  count: 2,
  reexports: {},
  unlisted: {},
}
const CARDS = [{ id: "a.\u2261" }, { id: "b" }]

test("reads the header and every record when characters straddle chunks", async () => {
  const { header, cards } = await readIndexFile(stream([HEADER, ...CARDS], 3))
  assert.deepEqual(header, HEADER)
  assert.deepEqual(cards, CARDS)
})

test("refuses a file with fewer records than its header says", async () => {
  await assert.rejects(
    readIndexFile(stream([HEADER, CARDS[0]], 64)),
    /incomplete: 1 of 2/
  )
})

function stream(records: object[], chunk: number) {
  const text = records.map((record) => `${JSON.stringify(record)}\n`).join("")
  const bytes = new Uint8Array(gzipSync(text))
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      for (let start = 0; start < bytes.length; start += chunk)
        controller.enqueue(bytes.slice(start, start + chunk))
      controller.close()
    },
  })
}
