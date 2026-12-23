import { useEffect, useRef, useState } from "react"

const DURATION_MS = 280
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)"

// Runs from the number on screen to a new one. The first value stands still.
export function useCountTo(value: number) {
  const [shown, setShown] = useState(value)
  const current = useRef(value)

  useEffect(() => {
    const from = current.current
    if (from === value) return
    const still = window.matchMedia(REDUCED_MOTION).matches
    const started = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const time = still ? 1 : Math.min(1, (now - started) / DURATION_MS)
      const eased = 1 - (1 - Math.max(0, time)) ** 3
      current.current = Math.round(from + (value - from) * eased)
      setShown(current.current)
      if (time < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [value])

  return shown
}
