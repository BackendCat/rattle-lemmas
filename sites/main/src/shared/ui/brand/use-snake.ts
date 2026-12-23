import { useEffect, useRef, useState } from "react"

import { gaze } from "@/shared/lib/gaze"
import { useWake } from "@/shared/lib/use-wake"

// As long as the longest of the moves in styles.css.
const MOVE_MS = 2150
const STRIKE_MS = 700
const SLEEP_AFTER_MS = 40_000
// How far the head turns and the eyes move, in degrees and drawing units.
const MAX_TURN = 13
const MAX_EYE = 5
// The neck, where the head turns, in the drawing's own coordinates.
const NECK = { x: 262, y: 150 }

const ACTIVITY = ["pointermove", "pointerdown", "keydown", "scroll"] as const
const STILL = "(prefers-reduced-motion: reduce)"

// What the snake does by itself: follows the pointer across its section,
// answers a touch, strikes at a click, and falls asleep when nobody moves.
export function useSnake() {
  const drawing = useRef<SVGSVGElement>(null)
  // The group whose coordinates the head is drawn in.
  const body = useRef<SVGGElement>(null)
  const { awake, wake } = useWake(MOVE_MS)
  const { awake: striking, wake: strike } = useWake(STRIKE_MS)
  const [asleep, setAsleep] = useState(false)

  useEffect(() => {
    const svg = drawing.current
    const host = svg?.closest("section") ?? svg?.parentElement
    if (!svg || !host || window.matchMedia(STILL).matches) return
    let frame = 0

    function look(turn: number, eyeX: number, eyeY: number) {
      svg?.style.setProperty("--turn", `${turn.toFixed(1)}deg`)
      svg?.style.setProperty("--eye-x", `${eyeX.toFixed(1)}px`)
      svg?.style.setProperty("--eye-y", `${eyeY.toFixed(1)}px`)
    }
    function handleMove({ clientX, clientY, pointerType }: PointerEvent) {
      if (pointerType !== "mouse") return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const matrix = body.current?.getScreenCTM()
        if (!matrix) return
        const point = new DOMPoint(clientX, clientY).matrixTransform(
          matrix.inverse()
        )
        const { turn, eyeX, eyeY } = gaze(NECK.x - point.x, NECK.y - point.y)
        look(turn * MAX_TURN, eyeX * MAX_EYE, eyeY * MAX_EYE)
      })
    }
    function handleLeave() {
      cancelAnimationFrame(frame)
      look(0, 0, 0)
    }

    host.addEventListener("pointermove", handleMove)
    host.addEventListener("pointerleave", handleLeave)
    host.addEventListener("focusin", wake)
    return () => {
      cancelAnimationFrame(frame)
      host.removeEventListener("pointermove", handleMove)
      host.removeEventListener("pointerleave", handleLeave)
      host.removeEventListener("focusin", wake)
    }
  }, [wake])

  useEffect(() => {
    let timer = setTimeout(() => setAsleep(true), SLEEP_AFTER_MS)
    function handleActivity() {
      clearTimeout(timer)
      timer = setTimeout(() => setAsleep(true), SLEEP_AFTER_MS)
      // It wakes with a start.
      setAsleep((slept) => {
        if (slept) queueMicrotask(wake)
        return false
      })
    }
    for (const name of ACTIVITY)
      window.addEventListener(name, handleActivity, { passive: true })
    return () => {
      clearTimeout(timer)
      for (const name of ACTIVITY)
        window.removeEventListener(name, handleActivity)
    }
  }, [wake])

  return { drawing, body, awake, striking, asleep, wake, strike }
}
