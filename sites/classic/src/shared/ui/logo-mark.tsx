type LogoMarkProps = {
  className?: string
}

export function LogoMark({ className }: LogoMarkProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path
        d="M5 3.500v17M5 12h15"
        className="fill-none stroke-brand"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  )
}
