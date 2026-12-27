import assert from "node:assert/strict"
import test from "node:test"

import { readCatalogSearch } from "./catalog-search"

test("catalog URLs only accept whole pages and an explicit checked flag", () => {
  for (const page of ["Infinity", "2.5", -2, 0, 1, [2], 1e30]) {
    assert.deepEqual(readCatalogSearch({ page, checked: "0" }), {})
  }
  for (const two of [2, "2"]) {
    assert.deepEqual(readCatalogSearch({ page: two, checked: 1 }), {
      checked: "1",
      page: "2",
    })
  }
})
