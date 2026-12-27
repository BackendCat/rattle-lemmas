import { LemmaKind, Topic } from "@site/shared/lemma"
import { CatalogSort } from "@site/shared/search"

export interface CatalogSearch {
  kind?: LemmaKind | undefined
  topic?: Topic | undefined
  checked?: string | undefined
  find?: string | undefined
  sort?: CatalogSort | undefined
  page?: string | undefined
}

// Reads the catalog filters out of an address, dropping anything unknown.
export function readCatalogSearch(
  search: Record<string, unknown>
): CatalogSearch {
  const page =
    typeof search.page === "number" || typeof search.page === "string"
      ? Number(search.page)
      : NaN
  return {
    ...only("kind", search.kind, Object.values(LemmaKind)),
    ...only("topic", search.topic, Object.values(Topic)),
    ...only("sort", search.sort, Object.values(CatalogSort)),
    ...(search.checked === "1" || search.checked === 1 ? { checked: "1" } : {}),
    ...(typeof search.find === "string" && search.find
      ? { find: search.find }
      : {}),
    ...(Number.isSafeInteger(page) && page > 1 ? { page: String(page) } : {}),
  }
}

function only<TKey extends string, TValue extends string>(
  key: TKey,
  value: unknown,
  allowed: TValue[]
) {
  const found = allowed.find((item) => item === value)
  return (found ? { [key]: found } : {}) as { [K in TKey]?: TValue }
}
