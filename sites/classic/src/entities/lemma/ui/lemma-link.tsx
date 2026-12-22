import { lemmaSlug } from "@site/shared/lemma"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

type LemmaLinkProps = {
  id: string
  className?: string
  children?: ReactNode
}

export function LemmaLink({
  id,
  className = "font-mono font-semibold prose-link",
  children = id,
}: LemmaLinkProps) {
  return (
    <Link to="/lemma/" search={{ id: lemmaSlug(id) }} className={className}>
      {children}
    </Link>
  )
}
