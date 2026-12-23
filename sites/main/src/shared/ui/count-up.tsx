import { useEffect, useState } from "react"

const DURATION_MS = 1200
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)"

// Once per visit, not every time the figures come back.
let counted = false

interface CountUpProps {
  value: number
}

// Runs from zero to the value. Until the script takes over the number keeps
// its place unseen (see .count-up), so it never shows, drops and climbs again;
// without a script it is simply there.
export function CountUp({ value }: CountUpProps) {
  const [shown, setShown] = useState(() => (counted ? value : null))
  const text = value.toLocaleString("en")

  useEffect(() => {
    if (counted || window.matchMedia(REDUCED_MOTION).matches) {
      setShown(value)
      return
    }
    let started: number | undefined
    let frame = requestAnimationFrame(function step(now) {
      started ??= now
      const time = Math.min(1, (now - started) / DURATION_MS)
      setShown(Math.round(value * (1 - (1 - time) ** 4)))
      if (time < 1) frame = requestAnimationFrame(step)
      else counted = true
    })
    return () => cancelAnimationFrame(frame)
  }, [value])

  return (
    <span className="relative inline-block">
      <span className={shown === value ? undefined : "count-up"}>{text}</span>
      {shown === null || shown === value ? null : (
        <span aria-hidden className="absolute inset-y-0 left-0">
          {shown.toLocaleString("en")}
        </span>
      )}
    </span>
  )
}
