import { useSyncExternalStore } from "react"

const subscribe = () => () => undefined

// False during prerender and hydration, true afterwards, so the first client
// render matches the static HTML and controls that need JavaScript appear only
// once they work.
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
}
