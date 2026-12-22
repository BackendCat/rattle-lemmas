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
