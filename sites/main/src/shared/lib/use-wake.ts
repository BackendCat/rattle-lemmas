import { useCallback, useEffect, useRef, useState } from "react"

// On for a while after each call, then off by itself. A drawing that answers
// the pointer this way always finishes its move, even if the pointer is gone.
export function useWake(durationMs: number) {
  const [awake, setAwake] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const wake = useCallback(() => {
    if (timer.current) return
    setAwake(true)
    timer.current = setTimeout(() => {
      timer.current = undefined
      setAwake(false)
    }, durationMs)
  }, [durationMs])

  useEffect(
    () => () => {
      clearTimeout(timer.current)
      timer.current = undefined
    },
    []
  )

  return { awake, wake }
}
