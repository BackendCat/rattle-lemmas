import { PACKAGE_NAME } from "@site/shared/config"
import { Link } from "@tanstack/react-router"
import { useEffect } from "react"
import type { CSSProperties } from "react"

import { useWake } from "@/shared/lib/use-wake"
import { cn } from "@/shared/lib/utils"
import { LogoMark, LogoTail } from "@/shared/ui/logo-mark"

import { LogoMood, useLogoSnake } from "./use-logo-snake"

// As long as the logo's moves in styles.css.
const MOVE_MS = 1500
// The two t share a crossbar, so they move as one.
const LETTERS = PACKAGE_NAME.split(/(tt|.)/).filter(Boolean)

interface LogoLinkProps {
  label: string
  mood?: LogoMood
  className?: string
  markClassName: string
  nameClassName: string
}

// The name with a head before it and a rattle after it: one snake. When it
// stirs, a wave runs from the head through the letters to the rattle, once.
export function LogoLink({
  label,
  mood = LogoMood.ALERT,
  className,
  markClassName,
  nameClassName,
}: LogoLinkProps) {
  const { awake, wake } = useWake(MOVE_MS)
  const { logo, head, tail, near, asleep } = useLogoSnake(mood)

  // The sleepy one stretches as it wakes up, before anyone touches it.
  useEffect(() => {
    if (mood === LogoMood.SLEEPY && !asleep) wake()
  }, [mood, asleep, wake])

  return (
    <Link
      ref={logo}
      to="/"
      search={{}}
      aria-label={label}
      data-awake={awake || undefined}
      data-near={near}
      data-asleep={asleep || undefined}
      onPointerEnter={wake}
      className={cn("logo flex shrink-0 items-center", className)}
    >
      <LogoMark ref={head} className={cn("logo-nod w-auto", markClassName)} />
      <span className={cn("font-title whitespace-nowrap", nameClassName)}>
        {LETTERS.map((letter, index) => (
          <span
            key={index}
            style={{ "--bend": index } as CSSProperties}
            className="logo-letter inline-block"
          >
            {letter}
          </span>
        ))}
      </span>
      <LogoTail ref={tail} className={cn("w-auto", markClassName)} />
    </Link>
  )
}
