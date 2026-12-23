import type { CSSProperties, Ref } from "react"

import { cn } from "@/shared/lib/utils"

const TAIL_BEADS: { x: number; height: number }[] = [
  { x: 14, height: 22 },
  { x: 22, height: 18 },
  { x: 30, height: 14 },
  { x: 38, height: 9 },
]

const HEAD =
  "M37 9.600C37 6.500 34.300 4 30 4 23 4 14.800 8 11.400 12.400 9.800 14.600 9.800 17.400 11.400 19.600 14.800 24 23 28 30 28 34.300 28 37 25.500 37 22.400Z"

const EYES = [10.8, 21.2]
// The two halves of the crossbar, folded forward before the tongue goes in.
const PRONGS = [
  { d: "M3 16V9.5", fold: "-90deg" },
  { d: "M3 16V22.5", fold: "90deg" },
]
// A letter Z over the head, for a logo that sleeps.
const SNORE = "M14 -7H20L14 0H20"
const SNORES = [0, 1, 2]

interface LogoMarkProps {
  className?: string
}

interface LogoPartProps extends LogoMarkProps {
  ref?: Ref<SVGSVGElement>
}

// The snake's head from above, its turnstile tongue and the first band. One
// group per move, as in the big snake; styles.css moves them.
export function LogoMark({ className, ref }: LogoPartProps) {
  return (
    <svg
      ref={ref}
      viewBox="0 0 50 32"
      aria-hidden
      className={cn("overflow-visible", className)}
    >
      <rect x="40" y="4" width="10" height="24" rx="3" className="fill-field" />
      <g className="logo-gaze">
        <g className="logo-tongue">
          <g
            className="logo-taste fill-none stroke-foreground"
            strokeWidth="3.200"
            strokeLinecap="round"
          >
            <path d="M11 16H3" />
            {PRONGS.map(({ d, fold }) => (
              <path
                key={d}
                d={d}
                style={{ "--fold": fold } as CSSProperties}
                className="logo-prong"
              />
            ))}
          </g>
        </g>
        <path d={HEAD} className="fill-foreground" />
        <g className="logo-eyes">
          {EYES.map((cy) => (
            <g key={cy} className="logo-lid">
              <circle
                cx="22.500"
                cy={cy}
                r="2"
                className="logo-blink fill-background"
              />
            </g>
          ))}
        </g>
      </g>
      {SNORES.map((z) => (
        <path
          key={z}
          d={SNORE}
          style={{ "--z": z } as CSSProperties}
          className="logo-z fill-none stroke-muted-foreground"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  )
}

// The other end of the snake: one more band and the rattle. It goes after the
// name, so the name is the body.
export function LogoTail({ className, ref }: LogoPartProps) {
  return (
    <svg
      ref={ref}
      viewBox="0 0 43 32"
      aria-hidden
      className={cn("overflow-visible", className)}
    >
      <rect x="0" y="4" width="10" height="24" rx="3" className="fill-field" />
      {TAIL_BEADS.map(({ x, height }, index) => (
        <rect
          key={x}
          x={x}
          y={16 - height / 2}
          width="5.500"
          height={height}
          rx="2.500"
          style={{ "--bend": index + 1 } as CSSProperties}
          className="logo-bead fill-foreground"
        />
      ))}
    </svg>
  )
}

// The head alone, in one colour, for the brand tile. Its eyes are holes.
export function SnakeHead({ className }: LogoMarkProps) {
  return (
    <svg
      viewBox="4 1 30 30"
      aria-hidden
      className={cn("overflow-visible", className)}
    >
      <path
        d="M11 16H3M3 9.500v13"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.200"
        strokeLinecap="round"
      />
      <path d={HEAD} fill="currentColor" />
      <circle cx="22.500" cy="10.800" r="2.200" className="fill-field" />
      <circle cx="22.500" cy="21.200" r="2.200" className="fill-field" />
    </svg>
  )
}
