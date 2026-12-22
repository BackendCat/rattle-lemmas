import { useEffect, useSyncExternalStore } from "react"

import { IndexState, startIndex, subscribeIndex } from "./search-client.ts"
import type { IndexStatus } from "./search-client.ts"

const SERVER_STATUS: IndexStatus = { state: IndexState.IDLE }
let snapshot: IndexStatus = SERVER_STATUS

export function useIndexStatus() {
  useEffect(startIndex, [])
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => SERVER_STATUS
  )
}

function subscribe(onChange: () => void) {
  return subscribeIndex((status) => {
    snapshot = status
    onChange()
  })
}
