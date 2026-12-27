import { useEffect, useState } from "react"

const SHOWN_FOR_MS = 1800

export const CopyState = {
  IDLE: "IDLE",
  COPIED: "COPIED",
  FAILED: "FAILED",
} as const
export type CopyState = (typeof CopyState)[keyof typeof CopyState]

export function useCopy(text: string, onFailure?: (text: string) => void) {
  const [state, setState] = useState<CopyState>(CopyState.IDLE)

  // The clipboard can be missing (insecure origin) or denied; the text stays
  // selectable either way.
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setState(CopyState.COPIED)
    } catch {
      setState(CopyState.FAILED)
      onFailure?.(text)
    }
  }

  useEffect(() => {
    if (state === CopyState.IDLE) return
    const timer = setTimeout(() => setState(CopyState.IDLE), SHOWN_FOR_MS)
    return () => clearTimeout(timer)
  }, [state])

  return { state, handleCopy }
}
