import { useEffect, useState } from "react"

import type { CatalogFilter, CatalogPage } from "./catalog.ts"
import { IndexState, runList } from "./search-client.ts"
import { useIndexStatus } from "./use-index-status.ts"

// Keeps the last page on screen while the next one is counted.
export function useCatalog(filter: CatalogFilter) {
  const status = useIndexStatus()
  const [page, setPage] = useState<CatalogPage | undefined>()
  const key = JSON.stringify(filter)
  // A retry after a failed load asks again.
  const failed = status.state === IndexState.FAILED

  useEffect(() => {
    if (failed) return
    let cancelled = false
    runList(JSON.parse(key) as CatalogFilter).then(
      (next) => {
        if (!cancelled) setPage(next)
      },
      // The index status already reports the failure.
      () => undefined
    )
    return () => {
      cancelled = true
    }
  }, [key, failed])

  return { status, page }
}
