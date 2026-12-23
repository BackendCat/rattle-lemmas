import type { CSSProperties } from "react"

import { cn } from "@/shared/lib/utils"

import { useSnake } from "./use-snake"

const Tone = {
  DARK: "DARK",
  LIGHT: "LIGHT",
} as const
type Tone = (typeof Tone)[keyof typeof Tone]

const TONE_CLASS: Record<Tone, string> = {
  [Tone.DARK]: "fill-snake-ink stroke-snake-ink",
  [Tone.LIGHT]: "fill-snake-belly stroke-snake-belly",
}

// The body from the neck to the tail: a straight piece or a quarter turn each.
// The stroke rounds the corners.
const PIECES: { tone: Tone; d: string }[] = [
  { tone: Tone.DARK, d: "M287 88H395V212H287Z" },
  {
    tone: Tone.LIGHT,
    d: "M441 89.4A162 162 0 0 1 577 209.9L456.8 240.6A38 38 0 0 0 424.9 212.3Z",
  },
  {
    tone: Tone.DARK,
    d: "M580.6 271A162 162 0 0 1 460.1 407L429.4 286.8A38 38 0 0 0 457.7 254.9Z",
  },
  { tone: Tone.LIGHT, d: "M407 288H342V412H407Z" },
  { tone: Tone.DARK, d: "M304 288H239V412H304Z" },
  {
    tone: Tone.LIGHT,
    d: "M193 289.4A162 162 0 0 0 57 409.9L177.2 440.6A38 38 0 0 1 209.1 412.3Z",
  },
  {
    tone: Tone.DARK,
    d: "M53.4 471A162 162 0 0 0 214 612H217V488L214 488A38 38 0 0 1 176.3 454.9Z",
  },
]

// Five segments, the same height as the body, getting smaller to the tip.
const RATTLE: { x: number; y: number; height: number }[] = [
  { x: 242, y: 475, height: 150 },
  { x: 287, y: 477, height: 146 },
  { x: 332, y: 485, height: 130 },
  { x: 377, y: 496, height: 108 },
  { x: 422, y: 510, height: 80 },
]

const HEAD =
  "M262 104.6C262 84.5 244.4 69.4 211.6 69.4C163.7 69.4 100.7 94.6 78 122.3C65.4 137.4 65.4 162.6 78 177.7C100.7 205.4 163.7 230.6 211.6 230.6C244.4 230.6 262 215.5 262 195.4Z"
const TONGUE = "M73 150H5"
// The two halves of its crossbar, folded forward before it is drawn in.
const PRONGS = [
  { d: "M5 150V112.2", fold: "-90deg" },
  { d: "M5 150V187.8", fold: "90deg" },
]
const EYES: { cx: number; cy: number }[] = [
  { cx: 156.2, cy: 108.4 },
  { cx: 156.2, cy: 191.6 },
]

// A letter Z above the head, for when it sleeps; upright, unlike the snake.
const SNORE = "M84 226H114L84 262H114"
const SNORES = [0, 1, 2]

// A wave runs from the neck to the rattle, one piece after another.
const WAVE_STEP_MS = 150

interface SnakeProps {
  className?: string
}

// A rattlesnake seen from above. Its tongue is a turnstile and it points down
// and to the left, at the search field.
export function Snake({ className }: SnakeProps) {
  const { drawing, body, awake, striking, asleep, wake, strike } = useSnake()

  return (
    <svg
      ref={drawing}
      data-awake={awake || undefined}
      data-striking={striking || undefined}
      data-asleep={asleep || undefined}
      onPointerEnter={wake}
      onClick={strike}
      viewBox="0 0 600 600"
      aria-hidden
      className={cn("snake overflow-visible", className)}
    >
      <g
        ref={body}
        transform="translate(110 8) rotate(-45 300 350) scale(0.885)"
      >
        <g strokeWidth="26" strokeLinejoin="round">
          {PIECES.map(({ tone, d }, index) => (
            <path
              key={d}
              d={d}
              className={cn("snake-wave", TONE_CLASS[tone])}
              style={{ animationDelay: `${index * WAVE_STEP_MS}ms` }}
            />
          ))}
        </g>
        {RATTLE.map(({ x, y, height }, index) => (
          <rect
            key={x}
            style={{ "--bend": index + 1 } as CSSProperties}
            x={x}
            y={y}
            width="39"
            height={height}
            rx="11"
            className="snake-tail fill-snake-belly"
          />
        ))}
        {/* One group per move, so that none of them has to wait for another. */}
        <g className="snake-lunge">
          <g className="snake-gaze">
            <g className="snake-head">
              <g className="snake-tongue">
                <g
                  className="snake-flick fill-none stroke-snake-belly"
                  strokeWidth="19"
                  strokeLinecap="round"
                >
                  <path d={TONGUE} />
                  {PRONGS.map(({ d, fold }) => (
                    <path
                      key={d}
                      d={d}
                      style={{ "--fold": fold } as CSSProperties}
                      className="snake-prong"
                    />
                  ))}
                </g>
              </g>
              <path d={HEAD} className="fill-snake-belly" />
              <g className="snake-eyes">
                {EYES.map(({ cx, cy }) => (
                  <g key={cy} className="snake-lid">
                    <circle
                      cx={cx}
                      cy={cy}
                      r="12"
                      className="snake-blink fill-snake-ink"
                    />
                  </g>
                ))}
              </g>
            </g>
          </g>
        </g>
      </g>
      {SNORES.map((z) => (
        <path
          key={z}
          d={SNORE}
          style={{ "--z": z } as CSSProperties}
          className="snake-z fill-none stroke-snake-belly"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  )
}
