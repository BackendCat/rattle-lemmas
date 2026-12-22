type LogoMarkProps = {
  className?: string
}

export function LogoMark({ className }: LogoMarkProps) {
  return (
    <svg viewBox="0 0 36 32" aria-hidden className={className}>
      <path
        d="M3 9v14M3 16h12"
        className="fill-none stroke-foreground"
        strokeWidth="3.400"
        strokeLinecap="round"
      />
      <path
        d="M34 4H24C16 4 10.500 9 10.500 16S16 28 24 28H34Z"
        className="fill-snake"
      />
      <path d="M28 4h4v24h-4z" className="fill-snake-ink" />
      <circle cx="20" cy="12" r="2.800" className="fill-snake-ink" />
    </svg>
  )
}

// The end of the body and the rattle. The name between the two marks is the
// rest of the snake.
function LogoTail({ className }: LogoMarkProps) {
  return (
    <svg viewBox="0 0 31 32" aria-hidden className={className}>
      <path d="M0 4h9v24H0z" className="fill-snake" />
      <path d="M3 4h3.600v24H3z" className="fill-snake-ink" />
      <g className="fill-rattle">
        <rect x="11" y="6" width="5" height="20" rx="2.300" />
        <rect x="17.700" y="8.250" width="5" height="15.500" rx="2.300" />
        <rect x="24.400" y="10.500" width="5" height="11" rx="2.300" />
      </g>
    </svg>
  )
}

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <LogoMark className="h-7 w-auto" />
      <span className="flex items-center gap-2 max-[430px]:sr-only">
        <span className="text-[18px] font-title">rattle-lemmas</span>
        <LogoTail className="h-7 w-auto" />
      </span>
    </span>
  )
}
