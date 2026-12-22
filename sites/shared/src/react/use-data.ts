import { useEffect, useState } from "react"

export const DataState = {
  LOADING: "LOADING",
  READY: "READY",
  MISSING: "MISSING",
  FAILED: "FAILED",
} as const

export type Data<TValue> =
  | { state: typeof DataState.LOADING }
  | { state: typeof DataState.READY; value: TValue }
  | { state: typeof DataState.MISSING }
  | { state: typeof DataState.FAILED; message: string }

const LOADING = { state: DataState.LOADING }

// Loads what the address names, for pages drawn in the browser. The key names
// the value; `read` returns undefined when there is none.
export function useData<TValue>(
  key: string,
  read: () => Promise<TValue | undefined>
): Data<TValue> {
  const [loaded, setLoaded] = useState<{ key: string; data: Data<TValue> }>()

  useEffect(() => {
    let cancelled = false
    function settle(data: Data<TValue>) {
      if (!cancelled) setLoaded({ key, data })
    }
    read().then(
      (value) =>
        settle(
          value === undefined
            ? { state: DataState.MISSING }
            : { state: DataState.READY, value }
        ),
      (error: unknown) =>
        settle({ state: DataState.FAILED, message: String(error) })
    )
    return () => {
      cancelled = true
    }
    // The key stands for the closure.
  }, [key])

  return loaded?.key === key ? loaded.data : LOADING
}
