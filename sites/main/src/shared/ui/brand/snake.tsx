import { cn } from "@/shared/lib/utils"

type SnakeProps = {
  className?: string
}

// The body is one line, so the bands are the same line drawn again with dashes.
const BODY = "M150 110H410A80 80 0 0 1 410 270H200A80 80 0 0 0 200 430H433"

const RATTLE = [
  { x: 444, height: 78 },
  { x: 474, height: 64 },
  { x: 504, height: 50 },
  { x: 534, height: 36 },
]

// A rattlesnake whose tongue is a turnstile. It faces the search field.
export function Snake({ className }: SnakeProps) {
  return (
    <svg
      viewBox="-44 40 612 450"
      aria-hidden
      className={cn("group/snake overflow-visible", className)}
    >
      <g className="fill-none">
        <path d={BODY} className="stroke-snake" strokeWidth="92" />
        <path
          d={BODY}
          className="stroke-snake-belly"
          strokeWidth="92"
          strokeDasharray="62 62"
          strokeDashoffset="-76"
        />
        <path
          d={BODY}
          className="stroke-snake-ink"
          strokeWidth="92"
          strokeDasharray="34 90"
          strokeDashoffset="-90"
        />
      </g>
      <g className="origin-[440px_430px] fill-snake-belly transition-transform duration-200 group-hover/snake:-rotate-6 motion-reduce:transform-none">
        {RATTLE.map(({ x, height }) => (
          <rect
            key={x}
            x={x}
            y={430 - height / 2}
            width="25"
            height={height}
            rx="11"
          />
        ))}
      </g>
      <path
        d="M54 112H-26M-26 82V142"
        className="origin-[54px_112px] fill-none stroke-snake-belly transition-transform duration-200 group-hover/snake:scale-x-75 motion-reduce:transform-none"
        strokeWidth="13"
        strokeLinecap="round"
      />
      <path
        d="M188 50C214 50 226 60 226 80V140C226 160 214 170 188 170H122C70 170 34 146 34 112S70 50 122 50Z"
        className="fill-snake"
      />
      <path
        d="M36 122C62 136 90 138 124 132"
        className="fill-none stroke-snake-ink"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <circle cx="126" cy="90" r="15" className="fill-snake-ink" />
      <circle cx="121" cy="85" r="4.500" className="fill-snake-belly" />
    </svg>
  )
}
