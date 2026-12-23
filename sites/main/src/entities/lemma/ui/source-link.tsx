import { sourceUrl } from "@site/shared/lemma"
import type { LemmaSource } from "@site/shared/lemma"
import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

interface SourceLinkProps {
  source: LemmaSource
  // The project is not public any more, so its address leads nowhere.
  gone: boolean
  className?: string
  children?: ReactNode
}

export function SourceLink({
  source,
  gone,
  className,
  children = `${source.path}:${source.line}`,
}: SourceLinkProps) {
  if (gone) return <span className={className}>{children}</span>
  return (
    <a className={cn("prose-link", className)} href={sourceUrl(source)}>
      {children}
    </a>
  )
}
