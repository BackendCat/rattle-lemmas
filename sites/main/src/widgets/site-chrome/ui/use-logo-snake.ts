import { useEffect, useRef, useState } from "react"

import { gaze } from "@/shared/lib/gaze"

export const LogoMood = {
  // Always watching.
  ALERT: "ALERT",
  // Asleep until someone comes close.
  SLEEPY: "SLEEPY",
} as const
export type LogoMood = (typeof LogoMood)[keyof typeof LogoMood]

export const Near = {
  NOBODY: "nobody",
  AROUND: "around",
  HEAD: "head",
  TAIL: "tail",
} as const
export type Near = (typeof Near)[keyof typeof Near]

// Distances from the drawing, in pixels.
const NOTICE = 220
const TOUCH = 34
const MAX_TURN = 20
const MAX_EYE = 1.2
// Where the neck is across the head's drawing.
const NECK = 0.74
const DOZE_MS = 1800

// Lets the small snake around the name feel the pointer: it looks from afar,
// tastes with its tongue near the head and rattles when its tail is in danger.
export function useLogoSnake(mood: LogoMood) {
  const logo = useRef<HTMLAnchorElement>(null)
  const head = useRef<SVGSVGElement>(null)
  const tail = useRef<SVGSVGElement>(null)
  const [near, setNear] = useState<Near>(Near.NOBODY)
  const [asleep, setAsleep] = useState(mood === LogoMood.SLEEPY)

  useEffect(() => {
    let frame = 0

    function look(turn: number, eyeX: number, eyeY: number) {
      const style = logo.current?.style
      style?.setProperty("--turn", `${turn.toFixed(1)}deg`)
      style?.setProperty("--eye-x", `${eyeX.toFixed(2)}px`)
      style?.setProperty("--eye-y", `${eyeY.toFixed(2)}px`)
    }
    function feel(x: number, y: number) {
      if (!logo.current || !head.current || !tail.current) return
      const headBox = head.current.getBoundingClientRect()
      if (
        distance(logo.current.getBoundingClientRect(), x, y) > NOTICE ||
        headBox.bottom < 0 ||
        headBox.top > window.innerHeight
      ) {
        look(0, 0, 0)
        setNear(Near.NOBODY)
        return
      }
      const { turn, eyeX, eyeY } = gaze(
        headBox.left + headBox.width * NECK - x,
        headBox.top + headBox.height / 2 - y
      )
      look(turn * MAX_TURN, eyeX * MAX_EYE, eyeY * MAX_EYE)
      if (distance(headBox, x, y) < TOUCH) setNear(Near.HEAD)
      else if (distance(tail.current.getBoundingClientRect(), x, y) < TOUCH)
        setNear(Near.TAIL)
      else setNear(Near.AROUND)
    }
    function handleMove({ clientX, clientY, pointerType }: PointerEvent) {
      if (pointerType !== "mouse") return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => feel(clientX, clientY))
    }
    function handleLeave() {
      cancelAnimationFrame(frame)
      look(0, 0, 0)
      setNear(Near.NOBODY)
    }

    window.addEventListener("pointermove", handleMove, { passive: true })
    document.documentElement.addEventListener("pointerleave", handleLeave)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("pointermove", handleMove)
      document.documentElement.removeEventListener("pointerleave", handleLeave)
    }
  }, [])

  const alone = near === Near.NOBODY
  useEffect(() => {
    if (mood !== LogoMood.SLEEPY) return
    const timer = setTimeout(() => setAsleep(alone), alone ? DOZE_MS : 0)
    return () => clearTimeout(timer)
  }, [mood, alone])

  return { logo, head, tail, near, asleep }
}

function distance(box: DOMRect, x: number, y: number) {
  return Math.hypot(
    Math.max(box.left - x, 0, x - box.right),
    Math.max(box.top - y, 0, y - box.bottom)
  )
}
