import { useEffect, useState } from "react"

import type { QueryMode } from "./protocol.ts"
import { IndexState, runQuery } from "./search-client.ts"
import type { SearchReply } from "./search-client.ts"
import { useIndexStatus } from "./use-index-status.ts"

const DEBOUNCE_MS = 120

// An outcome belongs to the text and mode it answered; the panel compares
// them with the current input before offering any action.
export interface SearchOutcome {
  reply: SearchReply
  text: string
  mode: QueryMode
}

export function useLemmaSearch(text: string, mode: QueryMode) {
  const status = useIndexStatus()
  const [outcome, setOutcome] = useState<SearchOutcome | undefined>()
  const trimmed = text.trim()
  // A retry after a failed load asks again.
  const failed = status.state === IndexState.FAILED

  useEffect(() => {
    if (failed) return
    if (!trimmed) {
      setOutcome(undefined)
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      runQuery(trimmed, mode).then(
        (reply) => {
          if (!cancelled) setOutcome({ reply, text: trimmed, mode })
        },
        // The index status already reports the failure.
        () => undefined
      )
    }, DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [trimmed, mode, failed])

  const current =
    outcome && outcome.text === trimmed && outcome.mode === mode
      ? outcome
      : undefined
  return { status, outcome, current }
}
